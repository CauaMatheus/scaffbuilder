import { beforeEach, describe, expect, it } from 'vitest';
import { migratePersistedFlows, useFlows } from '../src/state/flows.ts';
import { PROJECT_FORMAT, PROJECT_FORMAT_VERSION } from '@scaffbuilder/core';
import { useGeneration } from '../src/state/generation.ts';
import {
  applySpecReplacement,
  checkSpecReplacement,
  clearProject,
  currentProject,
  describeReplacement,
  loadProject,
  removeApi,
} from '../src/state/project.ts';
import { slugify, useSpecs } from '../src/state/specs.ts';

function specText(title: string, operations: Array<[string, string, string]>, version = '1'): string {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const [method, path, operationId] of operations) {
    const parameters = [...path.matchAll(/\{([^}]+)\}/g)].map((m) => ({ name: m[1], in: 'path', required: true, schema: { type: 'string' } }));
    paths[path] = {
      ...paths[path],
      [method]: {
        operationId,
        parameters,
        responses: {
          '200': {
            description: 'ok',
            content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string' } } } } },
          },
        },
      },
    };
  }
  return JSON.stringify({ openapi: '3.0.3', info: { title, version }, paths });
}

beforeEach(() => {
  useSpecs.getState().replaceAll([], undefined);
  useFlows.getState().replaceAll({}, undefined);
});

describe('specs', () => {
  it('cria ids a partir do título, sem acentos e sem repetir', () => {
    const spec = specText('API Contas - Open Finance Brasil', []);
    const added = useSpecs.getState().addSpecs([
      { name: 'a.json', text: spec },
      { name: 'b.json', text: spec },
      { name: 'quebrada.yaml', text: 'não: [é yaml' },
    ]);
    expect(added.map((a) => a.id)).toEqual(['api-contas-open-finance-brasil', 'api-contas-open-finance-brasil-2', 'quebrada']);
    expect(slugify('Ação & Reação!')).toBe('acao-reacao');
  });
});

describe('configurações por API', () => {
  it('guarda só o que foi escolhido e mantém as configurações ao trocar de versão', () => {
    const [api] = useSpecs.getState().addSpecs([{ name: 'core.json', text: specText('Core', []) }]);
    const specs = useSpecs.getState();
    specs.updateSettings(api!.id, { codeName: 'core', timeoutMs: 3000 });
    expect(useSpecs.getState().apis[0]?.settings).toEqual({ codeName: 'core', timeoutMs: 3000 });

    useSpecs.getState().replaceSpec(api!.id, 'core-v2.json', specText('Core', [], '2'));
    expect(useSpecs.getState().apis[0]).toMatchObject({ fileName: 'core-v2.json', settings: { codeName: 'core', timeoutMs: 3000 } });

    useSpecs.getState().updateSettings(api!.id, undefined);
    expect(useSpecs.getState().apis[0]).not.toHaveProperty('settings');
  });
});

describe('opções de geração', () => {
  it('vão e voltam no arquivo de projeto e somem com um projeto novo', () => {
    const generation = { target: 'java-quarkus', options: { basePackage: 'br.com.exemplo', layout: 'feature' } };
    loadProject({ format: PROJECT_FORMAT, formatVersion: PROJECT_FORMAT_VERSION, apis: [], flows: {}, generation });
    expect(useGeneration.getState().settings).toEqual(generation);
    expect(currentProject().generation).toEqual(generation);
    clearProject();
    expect(useGeneration.getState().settings).toBeUndefined();
    expect(currentProject()).not.toHaveProperty('generation');
  });
});

describe('fluxos', () => {
  it('usa as operações do núcleo e remove chamadas de uma API retirada', () => {
    const flows = useFlows.getState();
    const kept = flows.addCall('op', 'outra', 'x', { x: 0, y: 0 });
    const dropped = flows.addCall('op', 'core', 'y', { x: 10, y: 10 });
    flows.connect('op', { node: dropped, field: 'res:body' }, { node: kept, field: 'req:body' });
    flows.toggle('op', kept, 'body.data');
    useSpecs.getState().replaceAll([{ id: 'core', fileName: 'c', text: '' }, { id: 'outra', fileName: 'o', text: '' }], undefined);
    removeApi('core');
    const flow = useFlows.getState().flows.op!;
    expect(flow.calls.map((c) => c.id)).toEqual(['call-1']);
    expect(flow.mappings).toEqual([]);
    expect(flow.layout).toEqual({ positions: { 'call-1': { x: 0, y: 0 } }, sizes: {}, toggled: { 'call-1': ['body.data'] } });
  });

  it('migra o que a versão anterior da tela salvou no navegador', () => {
    const migrated = migratePersistedFlows(
      {
        selectedOperationId: 'op',
        canvases: {
          op: {
            calls: [{ id: 'chamada-1', apiId: 'core', operationId: 'x', position: { x: 1, y: 2 } }],
            mappings: [{ id: 'v', source: { node: 'contexto', field: 'ctx:now' }, target: { node: 'chamada-1', field: 'req:body' } }],
            positions: {},
            toggled: {},
            nextCall: 2,
          },
        },
      },
      1,
    );
    expect(migrated.selectedOperationId).toBe('op');
    expect(migrated.flows.op?.calls).toEqual([{ id: 'call-1', apiId: 'core', operationId: 'x' }]);
    expect(migrated.flows.op?.mappings[0]?.source).toEqual({ node: 'context', field: 'ctx:now' });
    expect(migrated.flows.op?.layout.positions).toEqual({ 'call-1': { x: 1, y: 2 } });
  });

  it('completa com transformações vazias os fluxos salvos antes delas (versão 3)', () => {
    const migrated = migratePersistedFlows({ flows: { op: { calls: [], loops: [], mappings: [], nextCall: 1, nextLoop: 1 } } }, 3);
    expect(migrated.flows.op?.transforms).toEqual([]);
    expect(migrated.flows.op?.nextTransform).toBe(1);
  });
});

describe('troca de versão de spec', () => {
  const principalV1 = specText('Contas', [
    ['get', '/accounts/{accountId}', 'getAccount'],
    ['get', '/accounts', 'listAccounts'],
  ]);
  const principalV2 = specText(
    'Contas',
    [
      ['get', '/accounts/{id}', 'accountsGetAccount'],
      ['get', '/accounts/{id}/limits', 'getLimits'],
    ],
    '2',
  );

  it('mostra o efeito antes de aplicar e atualiza as referências renomeadas', () => {
    useSpecs.getState().replaceAll([{ id: 'contas', fileName: 'v1.json', text: principalV1 }], 'contas');
    const flows = useFlows.getState();
    flows.select('getAccount');
    flows.moveNode('getAccount', 'output', { x: 5, y: 5 });
    flows.connect('listAccounts', { node: 'input', field: 'req:path.x' }, { node: 'output', field: 'res:body.name' });

    const check = checkSpecReplacement('contas', 'v2.json', principalV2);
    if (!check.ok) throw new Error(check.error);
    expect(check.replacement.diff).toEqual({
      added: ['getLimits'],
      removed: ['listAccounts'],
      renamed: [{ from: 'getAccount', to: 'accountsGetAccount' }],
    });
    expect(check.replacement.newlyBroken.map((d) => `${d.flow}:${d.code}`)).toEqual(['listAccounts:flow-operation-missing']);
    expect(describeReplacement(check.replacement)).toMatch(/getAccount → accountsGetAccount/);

    applySpecReplacement(check.replacement);
    expect(useSpecs.getState().apis[0]).toMatchObject({ fileName: 'v2.json', text: principalV2 });
    expect(Object.keys(useFlows.getState().flows).sort()).toEqual(['accountsGetAccount', 'listAccounts']);
    expect(useFlows.getState().selectedOperationId).toBe('accountsGetAccount');
  });

  it('recusa uma nova versão que não pode ser lida', () => {
    useSpecs.getState().replaceAll([{ id: 'contas', fileName: 'v1.json', text: principalV1 }], 'contas');
    const check = checkSpecReplacement('contas', 'ruim.yaml', 'openapi: 3.1.0\ninfo: {title: X, version: "1"}');
    expect(check).toEqual({ ok: false, error: expect.stringMatching(/não pôde ser lida: OpenAPI 3\.1\.0/) });
  });
});
