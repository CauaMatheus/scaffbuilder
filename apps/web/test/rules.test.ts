import { loadApi } from '@scaffbuilder/core';
import { describe, expect, it } from 'vitest';
import { compatibility, type TypedEnd } from '../src/canvas/compat.ts';
import { callStages, wouldCreateCycle } from '../src/canvas/graph.ts';
import type { Mapping } from '../src/state/canvases.ts';

const model = loadApi(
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

const end = (type: TypedEnd['type'], apiId = 'a'): TypedEnd => ({ model, apiId, type });
const str = (format?: string) => ({ kind: 'primitive' as const, type: 'string' as const, ...(format ? { format } : {}) });

describe('compatibilidade de tipos', () => {
  it.each([
    ['mesmo primitivo', end(str()), end(str()), 'ok'],
    ['formato só de um lado', end(str('uuid')), end(str()), 'ok'],
    ['formatos diferentes', end(str('date-time')), end(str('date')), 'conversion'],
    ['inteiro para número', end({ kind: 'primitive', type: 'integer' }), end({ kind: 'primitive', type: 'number' }), 'ok'],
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
    ['qualquer coisa', end({ kind: 'any' }), end(str()), 'conversion'],
  ] as const)('%s', (_, source, target, expected) => {
    expect(compatibility(source, target)).toBe(expected);
  });
});

const link = (from: string, to: string): Mapping => ({
  id: `${from}->${to}`,
  source: { node: from, field: 'res:body' },
  target: { node: to, field: 'req:body' },
});

describe('ciclos e etapas', () => {
  it('recusa ligar um nó a ele mesmo ou fechar um ciclo', () => {
    const mappings = [link('a', 'b'), link('b', 'c')];
    expect(wouldCreateCycle(mappings, 'a', 'a')).toBe(true);
    expect(wouldCreateCycle(mappings, 'c', 'a')).toBe(true);
    expect(wouldCreateCycle(mappings, 'a', 'c')).toBe(false);
    expect(wouldCreateCycle(mappings, 'entrada', 'a')).toBe(false);
  });

  it('agrupa em etapas as chamadas que podem rodar em paralelo', () => {
    const stages = callStages(['a', 'b', 'c', 'd'], [link('entrada', 'a'), link('a', 'c'), link('b', 'c'), link('c', 'saida')]);
    expect(Object.fromEntries(stages)).toEqual({ a: 1, b: 1, c: 2, d: 1 });
  });
});
