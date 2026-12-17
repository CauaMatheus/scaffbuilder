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

describe('project file', () => {
  it('writes keys in a stable order', () => {
    expect(stableStringify({ b: 1, a: { d: [{ z: 1, y: 2 }], c: 2 } })).toBe(
      JSON.stringify({ a: { c: 2, d: [{ y: 2, z: 1 }] }, b: 1 }, null, 2),
    );
  });

  it('reads back what it wrote', () => {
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

  it('migrates the web app format 1', () => {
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

  it('discards invalid entries and fixes the call counter', () => {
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
    ['not JSON', '{', /JSON válido/],
    ['another format', '{"format":"outra-coisa"}', /não é um projeto/],
    ['a future version', '{"format":"scaffbuilder-project","formatVersion":9}', /Versão de projeto 9/],
    ['an incomplete spec', '{"format":"scaffbuilder-project","formatVersion":3,"apis":[{"id":"x"}]}', /specs sem id/],
  ])('refuses %s', (_, text, message) => {
    const parsed = parseProject(text);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toMatch(message);
  });
});

describe('flow operations', () => {
  it('links fields and replaces the previous link to the same target', () => {
    let flow = addCall(emptyFlow(), 'core', 'getClient', { x: 0, y: 0 }).flow;
    flow = connect(flow, { node: 'input', field: 'req:path.id' }, { node: 'call-1', field: 'req:path.clientId' });
    flow = connect(flow, { node: 'context', field: 'ctx:now' }, { node: 'call-1', field: 'req:path.clientId' });
    expect(flow.mappings.map((m) => m.source.node)).toEqual(['context']);
    expect(removeMapping(flow, flow.mappings[0]!.id).mappings).toEqual([]);
  });

  it('numbers calls without reusing numbers and cleans up what belonged to the removed call', () => {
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

  it('moves nodes and toggles fields, keeping only what differs from the default', () => {
    let flow = moveNode(emptyFlow(), 'output', { x: 900, y: 10 });
    flow = toggleField(flow, 'output', 'body.data');
    flow = toggleField(flow, 'output', 'body.meta');
    flow = toggleField(flow, 'output', 'body.data');
    expect(flow.layout).toEqual({ positions: { output: { x: 900, y: 10 } }, sizes: {}, toggled: { output: ['body.meta'] } });
  });

  it('removes the calls to an API from every flow', () => {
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

describe('cycles and stages', () => {
  it('refuses to link a node to itself or to close a cycle', () => {
    const flow = flowWith(['a', 'b', 'c'], [link('a', 'b'), link('b', 'c')]);
    expect(wouldCreateCycle(flow, 'a', 'a')).toBe(true);
    expect(wouldCreateCycle(flow, 'c', 'a')).toBe(true);
    expect(wouldCreateCycle(flow, 'a', 'c')).toBe(false);
    expect(wouldCreateCycle(flow, 'input', 'a')).toBe(false);
  });

  it('groups the calls that can run in parallel into stages', () => {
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

describe('type compatibility', () => {
  it.each([
    ['same primitive', end(str()), end(str()), 'ok'],
    ['text with a format that stays text', end(str('double')), end(str()), 'ok'],
    ['UUID to text', end(str('uuid')), end(str()), 'conversion'],
    ['text to number', end(str()), end({ kind: 'primitive', type: 'integer' }), 'conversion'],
    ['date-time to date', end(str('date-time')), end(str('date')), 'conversion'],
    ['date to date-time', end(str('date')), end(str('date-time')), 'transform'],
    ['boolean to number', end({ kind: 'primitive', type: 'boolean' }), end({ kind: 'primitive', type: 'number' }), 'transform'],
    ['integer to number', end({ kind: 'primitive', type: 'integer' }), end({ kind: 'primitive', type: 'number' }), 'conversion'],
    ['number to text', end({ kind: 'primitive', type: 'number' }), end(str()), 'conversion'],
    ['same named type from the same API', end({ kind: 'named', name: 'Money' }), end({ kind: 'named', name: 'Money' }), 'ok'],
    ['same name in another API', end({ kind: 'named', name: 'Money' }), end({ kind: 'named', name: 'Money' }, 'b'), 'object'],
    ['different objects', end({ kind: 'named', name: 'Money' }), end({ kind: 'named', name: 'Other' }), 'object'],
    ['enum to text', end({ kind: 'named', name: 'Status' }), end(str()), 'conversion'],
    ['enum from another API', end({ kind: 'named', name: 'Status' }), end({ kind: 'named', name: 'Status' }, 'b'), 'conversion'],
    ['lists of equal primitives', end({ kind: 'array', items: str() }), end({ kind: 'array', items: str() }), 'ok'],
    [
      'lists of different objects',
      end({ kind: 'array', items: { kind: 'named', name: 'Money' } }),
      end({ kind: 'array', items: { kind: 'named', name: 'Other' } }),
      'object',
    ],
    ['text to enum', end(str()), end({ kind: 'named', name: 'Status' }), 'conversion'],
    ['object to text', end({ kind: 'named', name: 'Money' }), end(str()), 'transform'],
    ['anything', end({ kind: 'any' }), end(str()), 'transform'],
  ] as const)('%s', (_, source, target, expected) => {
    expect(compatibility(source, target)).toBe(expected);
  });
});
