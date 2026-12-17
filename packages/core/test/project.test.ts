import { describe, expect, it } from 'vitest';
import {
  addCall,
  callStages,
  compatibility,
  connect,
  dropApi,
  emptyFlow,
  loadApi,
  moveNode,
  parseProject,
  PROJECT_FORMAT_VERSION,
  removeCall,
  removeMapping,
  serializeProject,
  stableStringify,
  toggleField,
  wouldCreateCycle,
  type Flow,
  type Mapping,
  type TypedEnd,
} from '../src/index.ts';

describe('arquivo de projeto', () => {
  it('grava chaves em ordem estável', () => {
    expect(stableStringify({ b: 1, a: { d: [{ z: 1, y: 2 }], c: 2 } })).toBe(
      JSON.stringify({ a: { c: 2, d: [{ y: 2, z: 1 }] }, b: 1 }, null, 2),
    );
  });

  it('lê de volta o que gravou', () => {
    const flow = addCall(emptyFlow(), 'core', 'getClient', { x: 10, y: 20 }).flow;
    const project = {
      apis: [{ id: 'core', fileName: 'core.yaml', text: 'openapi: 3.0.3' }],
      principalId: 'core',
      selectedOperationId: 'op',
      flows: { op: connect(flow, { node: 'input', field: 'req:path.id' }, { node: 'call-1', field: 'req:path.clientId' }) },
      generation: { target: 'java-quarkus', options: { basePackage: 'com.exemplo' } },
    };
    const parsed = parseProject(serializeProject(project));
    expect(parsed).toEqual({ ok: true, warnings: [], project: { format: 'scaffbuilder-project', formatVersion: PROJECT_FORMAT_VERSION, ...project } });
  });

  it('migra o formato 1 do app web', () => {
    const v1 = {
      format: 'scaffbuilder-project',
      formatVersion: 1,
      apis: [{ id: 'a', fileName: 'a.yaml', text: '' }],
      principalId: 'a',
      canvases: {
        op: {
          calls: [{ id: 'chamada-2', apiId: 'b', operationId: 'getB', position: { x: 5, y: 6 } }],
          mappings: [
            {
              id: 'velho',
              source: { node: 'entrada', field: 'req:path.id' },
              target: { node: 'chamada-2', field: 'req:path.bId' },
            },
          ],
          positions: { saida: { x: 900, y: 0 } },
          toggled: { saida: ['body.data'] },
          nextCall: 3,
        },
      },
    };
    const parsed = parseProject(JSON.stringify(v1));
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.migratedFrom).toBe(1);
    expect(parsed.project.flows.op).toEqual({
      calls: [{ id: 'call-2', apiId: 'b', operationId: 'getB' }],
      loops: [],
      transforms: [],
      streamingOff: [],
      nextLoop: 1,
      nextTransform: 1,
      mappings: [
        {
          id: 'input|req:path.id->call-2|req:path.bId',
          source: { node: 'input', field: 'req:path.id' },
          target: { node: 'call-2', field: 'req:path.bId' },
        },
      ],
      layout: { positions: { output: { x: 900, y: 0 }, 'call-2': { x: 5, y: 6 } }, sizes: {}, toggled: { output: ['body.data'] } },
      nextCall: 3,
    });
  });

  it('descarta entradas inválidas e corrige o contador de chamadas', () => {
    const parsed = parseProject(
      JSON.stringify({
        format: 'scaffbuilder-project',
        formatVersion: 3,
        apis: [],
        flows: {
          op: {
            calls: [{ id: 'call-7', apiId: 'x', operationId: 'y' }, { id: 1 }, { id: 'call-8', apiId: 'x', operationId: 'z', guard: { operator: 'nada' } }],
            loops: [{ id: 'loop-4', source: { node: 'call-7', field: 'res:body.items' } }, { id: 'loop-5' }],
            mappings: [{ source: 'x' }],
            nextCall: 2,
          },
        },
      }),
    );
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.project.flows.op?.calls.map((c) => [c.id, c.guard])).toEqual([
      ['call-7', undefined],
      ['call-8', undefined],
    ]);
    expect(parsed.project.flows.op?.loops.map((l) => l.id)).toEqual(['loop-4']);
    expect(parsed.project.flows.op?.nextCall).toBe(9);
    expect(parsed.project.flows.op?.nextLoop).toBe(5);
    expect(parsed.warnings).toEqual(['Fluxo op: 4 entrada(s) inválida(s) foram descartadas.']);
  });

  it.each([
    ['não é JSON', '{', /JSON válido/],
    ['outro formato', '{"format":"outra-coisa"}', /não é um projeto/],
    ['versão futura', '{"format":"scaffbuilder-project","formatVersion":9}', /Versão de projeto 9/],
    ['spec incompleta', '{"format":"scaffbuilder-project","formatVersion":3,"apis":[{"id":"x"}]}', /specs sem id/],
  ])('recusa %s', (_, text, message) => {
    const parsed = parseProject(text);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toMatch(message);
  });
});

describe('operações do fluxo', () => {
  it('liga campos e substitui a ligação anterior do mesmo destino', () => {
    let flow = addCall(emptyFlow(), 'core', 'getClient', { x: 0, y: 0 }).flow;
    flow = connect(flow, { node: 'input', field: 'req:path.id' }, { node: 'call-1', field: 'req:path.clientId' });
    flow = connect(flow, { node: 'context', field: 'ctx:now' }, { node: 'call-1', field: 'req:path.clientId' });
    expect(flow.mappings.map((m) => m.source.node)).toEqual(['context']);
    expect(removeMapping(flow, flow.mappings[0]!.id).mappings).toEqual([]);
  });

  it('numera chamadas sem reaproveitar números e limpa o que era da chamada removida', () => {
    let flow = emptyFlow();
    const first = addCall(flow, 'core', 'a', { x: 1, y: 1 });
    const second = addCall(first.flow, 'core', 'b', { x: 2, y: 2 });
    flow = connect(second.flow, { node: first.id, field: 'res:body' }, { node: second.id, field: 'req:body' });
    flow = toggleField(flow, first.id, 'body.data');
    flow = removeCall(flow, first.id);
    const third = addCall(flow, 'core', 'c', { x: 3, y: 3 });
    expect([first.id, second.id, third.id]).toEqual(['call-1', 'call-2', 'call-3']);
    expect(third.flow.mappings).toEqual([]);
    expect(third.flow.layout).toEqual({ positions: { 'call-2': { x: 2, y: 2 }, 'call-3': { x: 3, y: 3 } }, sizes: {}, toggled: {} });
  });

  it('move nós e alterna campos guardando só o que difere do padrão', () => {
    let flow = moveNode(emptyFlow(), 'output', { x: 900, y: 10 });
    flow = toggleField(flow, 'output', 'body.data');
    flow = toggleField(flow, 'output', 'body.meta');
    flow = toggleField(flow, 'output', 'body.data');
    expect(flow.layout).toEqual({ positions: { output: { x: 900, y: 10 } }, sizes: {}, toggled: { output: ['body.meta'] } });
  });

  it('remove de todos os fluxos as chamadas a uma API', () => {
    let flow = addCall(emptyFlow(), 'outra', 'x', { x: 0, y: 0 }).flow;
    flow = addCall(flow, 'core', 'y', { x: 0, y: 0 }).flow;
    flow = connect(flow, { node: 'call-2', field: 'res:body' }, { node: 'call-1', field: 'req:body' });
    const result = dropApi({ op: flow }, 'core').op!;
    expect(result.calls.map((c) => c.id)).toEqual(['call-1']);
    expect(result.mappings).toEqual([]);
  });
});

const link = (from: string, to: string): Mapping => ({
  id: `${from}->${to}`,
  source: { node: from, field: 'res:body' },
  target: { node: to, field: 'req:body' },
});

function flowWith(calls: string[], mappings: Mapping[]): Flow {
  return { ...emptyFlow(), calls: calls.map((id) => ({ id, apiId: 'x', operationId: id })), mappings };
}

describe('ciclos e etapas', () => {
  it('recusa ligar um nó a ele mesmo ou fechar um ciclo', () => {
    const flow = flowWith(['a', 'b', 'c'], [link('a', 'b'), link('b', 'c')]);
    expect(wouldCreateCycle(flow, 'a', 'a')).toBe(true);
    expect(wouldCreateCycle(flow, 'c', 'a')).toBe(true);
    expect(wouldCreateCycle(flow, 'a', 'c')).toBe(false);
    expect(wouldCreateCycle(flow, 'input', 'a')).toBe(false);
  });

  it('agrupa em etapas as chamadas que podem rodar em paralelo', () => {
    const flow = flowWith(['a', 'b', 'c', 'd'], [link('input', 'a'), link('a', 'c'), link('b', 'c'), link('c', 'output')]);
    expect(Object.fromEntries(callStages(flow))).toEqual({ a: 1, b: 1, c: 2, d: 1 });
  });
});

const typesModel = loadApi(
  JSON.stringify({
    openapi: '3.0.3',
    info: { title: 'X', version: '1' },
    paths: {},
    components: {
      schemas: {
        Status: { type: 'string', enum: ['A', 'B'] },
        Money: { type: 'object', properties: { amount: { type: 'string' } } },
        Other: { type: 'object', properties: { value: { type: 'number' } } },
      },
    },
  }),
).model!;

const end = (type: TypedEnd['type'], apiId = 'a'): TypedEnd => ({ model: typesModel, apiId, type });
const str = (format?: string) => ({ kind: 'primitive' as const, type: 'string' as const, ...(format ? { format } : {}) });

describe('compatibilidade de tipos', () => {
  it.each([
    ['mesmo primitivo', end(str()), end(str()), 'ok'],
    ['texto com formato que continua texto', end(str('double')), end(str()), 'ok'],
    ['UUID para texto', end(str('uuid')), end(str()), 'conversion'],
    ['texto para número', end(str()), end({ kind: 'primitive', type: 'integer' }), 'conversion'],
    ['data/hora para data', end(str('date-time')), end(str('date')), 'conversion'],
    ['data para data/hora', end(str('date')), end(str('date-time')), 'transform'],
    ['booleano para número', end({ kind: 'primitive', type: 'boolean' }), end({ kind: 'primitive', type: 'number' }), 'transform'],
    ['inteiro para número', end({ kind: 'primitive', type: 'integer' }), end({ kind: 'primitive', type: 'number' }), 'conversion'],
    ['número para texto', end({ kind: 'primitive', type: 'number' }), end(str()), 'conversion'],
    ['mesmo tipo nomeado da mesma API', end({ kind: 'named', name: 'Money' }), end({ kind: 'named', name: 'Money' }), 'ok'],
    ['mesmo nome em outra API', end({ kind: 'named', name: 'Money' }), end({ kind: 'named', name: 'Money' }, 'b'), 'object'],
    ['objetos diferentes', end({ kind: 'named', name: 'Money' }), end({ kind: 'named', name: 'Other' }), 'object'],
    ['enum para texto', end({ kind: 'named', name: 'Status' }), end(str()), 'conversion'],
    ['enum de outra API', end({ kind: 'named', name: 'Status' }), end({ kind: 'named', name: 'Status' }, 'b'), 'conversion'],
    ['listas de primitivos iguais', end({ kind: 'array', items: str() }), end({ kind: 'array', items: str() }), 'ok'],
    [
      'listas de objetos diferentes',
      end({ kind: 'array', items: { kind: 'named', name: 'Money' } }),
      end({ kind: 'array', items: { kind: 'named', name: 'Other' } }),
      'object',
    ],
    ['texto para enum', end(str()), end({ kind: 'named', name: 'Status' }), 'conversion'],
    ['objeto para texto', end({ kind: 'named', name: 'Money' }), end(str()), 'transform'],
    ['qualquer coisa', end({ kind: 'any' }), end(str()), 'transform'],
  ] as const)('%s', (_, source, target, expected) => {
    expect(compatibility(source, target)).toBe(expected);
  });
});
