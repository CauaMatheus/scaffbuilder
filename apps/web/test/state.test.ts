import { beforeEach, describe, expect, it } from 'vitest';
import { useCanvases } from '../src/state/canvases.ts';
import { parseProject, serializeProject, stableStringify } from '../src/state/project.ts';
import { slugify, useSpecs } from '../src/state/specs.ts';

const KEY = 'getAccounts';

beforeEach(() => {
  useSpecs.getState().replaceAll([], undefined);
  useCanvases.getState().replaceAll({}, undefined);
});

describe('estado do canvas', () => {
  it('liga campos e substitui a ligação anterior do mesmo destino', () => {
    const s = useCanvases.getState();
    const call = s.addCall(KEY, 'core', 'obterSaldo', { x: 0, y: 0 });
    s.connect(KEY, { node: 'entrada', field: 'req:path.id' }, { node: call, field: 'req:path.idConta' });
    s.connect(KEY, { node: 'contexto', field: 'ctx:now' }, { node: call, field: 'req:path.idConta' });
    const mappings = useCanvases.getState().canvases[KEY]!.mappings;
    expect(mappings).toHaveLength(1);
    expect(mappings[0]!.source).toEqual({ node: 'contexto', field: 'ctx:now' });
  });

  it('numera chamadas sem reaproveitar números e limpa ligações ao remover', () => {
    const s = useCanvases.getState();
    const first = s.addCall(KEY, 'core', 'a', { x: 0, y: 0 });
    const second = s.addCall(KEY, 'core', 'b', { x: 0, y: 0 });
    s.connect(KEY, { node: first, field: 'res:body' }, { node: second, field: 'req:body' });
    s.removeCall(KEY, first);
    const third = s.addCall(KEY, 'core', 'c', { x: 0, y: 0 });
    const canvas = useCanvases.getState().canvases[KEY]!;
    expect([first, second, third]).toEqual(['chamada-1', 'chamada-2', 'chamada-3']);
    expect(canvas.mappings).toEqual([]);
  });

  it('remove as chamadas de uma API retirada do projeto', () => {
    const s = useCanvases.getState();
    const kept = s.addCall(KEY, 'outra', 'x', { x: 0, y: 0 });
    const dropped = s.addCall(KEY, 'core', 'y', { x: 0, y: 0 });
    s.connect(KEY, { node: dropped, field: 'res:body' }, { node: kept, field: 'req:body' });
    s.dropApi('core');
    const canvas = useCanvases.getState().canvases[KEY]!;
    expect(canvas.calls.map((c) => c.id)).toEqual([kept]);
    expect(canvas.mappings).toEqual([]);
  });

  it('guarda só os campos cujo estado aberto/fechado difere do padrão', () => {
    const s = useCanvases.getState();
    s.toggle(KEY, 'saida', 'body.data');
    s.toggle(KEY, 'saida', 'body.meta');
    s.toggle(KEY, 'saida', 'body.data');
    expect(useCanvases.getState().canvases[KEY]!.toggled).toEqual({ saida: ['body.meta'] });
  });
});

describe('specs', () => {
  it('cria ids a partir do título, sem acentos e sem repetir', () => {
    const spec = JSON.stringify({ openapi: '3.0.3', info: { title: 'API Contas - Open Finance Brasil', version: '1' }, paths: {} });
    const added = useSpecs.getState().addSpecs([
      { name: 'a.json', text: spec },
      { name: 'b.json', text: spec },
      { name: 'quebrada.yaml', text: 'não: [é yaml' },
    ]);
    expect(added.map((a) => a.id)).toEqual(['api-contas-open-finance-brasil', 'api-contas-open-finance-brasil-2', 'quebrada']);
    expect(slugify('Ação & Reação!')).toBe('acao-reacao');
  });
});

describe('arquivo de projeto', () => {
  it('grava chaves em ordem estável', () => {
    expect(stableStringify({ b: 1, a: { d: [{ z: 1, y: 2 }], c: 2 } })).toBe(
      JSON.stringify({ a: { c: 2, d: [{ y: 2, z: 1 }] }, b: 1 }, null, 2),
    );
  });

  it('lê de volta o que gravou', () => {
    const project = {
      apis: [{ id: 'x', fileName: 'x.yaml', text: 'openapi: 3.0.3' }],
      principalId: 'x',
      selectedOperationId: 'op',
      canvases: { op: { calls: [], mappings: [], positions: {}, toggled: {}, nextCall: 1 } },
    };
    const parsed = parseProject(serializeProject(project));
    expect(parsed).toEqual({ ok: true, project: { format: 'scaffbuilder-project', formatVersion: 1, ...project } });
  });

  it.each([
    ['não é JSON', '{', /JSON válido/],
    ['outro formato', '{"format":"outra-coisa"}', /não é um projeto/],
    ['versão futura', '{"format":"scaffbuilder-project","formatVersion":9}', /Versão de projeto 9/],
    ['spec incompleta', '{"format":"scaffbuilder-project","formatVersion":1,"apis":[{"id":"x"}]}', /specs sem id/],
  ])('recusa %s', (_, text, message) => {
    const parsed = parseProject(text);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toMatch(message);
  });
});
