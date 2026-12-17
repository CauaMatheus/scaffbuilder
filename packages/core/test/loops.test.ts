import { describe, expect, it } from 'vitest';
import {
  addCall,
  addLoop,
  analyzeFlow,
  callStages,
  connect,
  emptyFlow,
  loadApi,
  removeCall,
  removeLoop,
  resizeNode,
  setCallLoop,
  setGuard,
  setLoopTarget,
  toggleStreaming,
  type ApiModel,
  type Flow,
  type FlowDiagnostic,
} from '../src/index.ts';

const object = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', required, properties });
const json = (schema: unknown) => ({ '200': { description: 'ok', content: { 'application/json': { schema } } } });

// Principal: GET /summary/accounts → { title!, accounts!: [{ accountId!, available!, reserved, count }] }
function principalSpec(mediaType = 'application/json'): ApiModel {
  return loadApi(
    JSON.stringify({
      openapi: '3.0.3',
      info: { title: 'Resumo', version: '1' },
      paths: {
        '/summary/accounts': {
          get: {
            operationId: 'getAccountsSummary',
            responses: {
              '200': {
                description: 'ok',
                content: {
                  [mediaType]: {
                    schema: object(
                      {
                        title: { type: 'string' },
                        accounts: {
                          type: 'array',
                          items: object(
                            {
                              accountId: { type: 'string' },
                              available: { type: 'string' },
                              reserved: { type: 'string' },
                              count: { type: 'integer' },
                            },
                            ['accountId', 'available'],
                          ),
                        },
                      },
                      ['title', 'accounts'],
                    ),
                  },
                },
              },
            },
          },
        },
      },
    }),
  ).model!;
}

// Secundária "Contas": lista de contas, saldo por conta e saldo reservado por conta.
const contas = loadApi(
  JSON.stringify({
    openapi: '3.0.3',
    info: { title: 'Contas', version: '1' },
    paths: {
      '/accounts': {
        get: {
          operationId: 'listAccounts',
          responses: json(
            object({
              data: {
                type: 'array',
                items: object({
                  accountId: { type: 'string' },
                  type: { type: 'string', enum: ['CHECKING', 'SAVINGS'] },
                  hasReserved: { type: 'boolean' },
                }),
              },
              meta: object({ total: { type: 'integer' } }),
            }),
          ),
        },
      },
      '/accounts/{accountId}/balances': {
        get: {
          operationId: 'getBalances',
          parameters: [{ name: 'accountId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: json(object({ data: object({ available: { type: 'number' }, hasReservedBalance: { type: 'boolean' } }) })),
        },
      },
      '/accounts/{accountId}/reserved': {
        get: {
          operationId: 'getReserved',
          parameters: [{ name: 'accountId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: json(object({ data: object({ amount: { type: 'string' } }) })),
        },
      },
    },
  }),
).model!;

const KEY = 'getAccountsSummary';

function analyze(flow: Flow, principal = principalSpec()) {
  return analyzeFlow({
    flowKey: KEY,
    flow,
    principal: { apiId: 'resumo', model: principal },
    models: new Map([
      ['resumo', principal],
      ['contas', contas],
    ]),
  });
}

function codes(diagnostics: FlowDiagnostic[], severity?: FlowDiagnostic['severity']): string[] {
  return diagnostics.filter((d) => !severity || d.severity === severity).map((d) => `${d.code}${d.field ? ` ${d.field}` : ''}`);
}

const at = { x: 0, y: 0 };
const size = { width: 600, height: 400 };

/** Lista de contas → "Para cada" conta → saldo (e, se houver, saldo reservado) → saída. */
function fanOut(): Flow {
  let flow = addCall(emptyFlow(), 'contas', 'listAccounts', at).flow; // call-1
  flow = addLoop(flow, { node: 'call-1', field: 'res:body.data' }, { x: 400, y: 0 }, size).flow; // loop-1
  flow = setLoopTarget(flow, 'loop-1', { node: 'output', field: 'res:body.accounts' });
  flow = addCall(flow, 'contas', 'getBalances', { x: 20, y: 60 }, 'loop-1').flow; // call-2
  flow = addCall(flow, 'contas', 'getReserved', { x: 20, y: 260 }, 'loop-1').flow; // call-3
  flow = setGuard(flow, 'call-3', { field: { node: 'call-2', field: 'res:body.data.hasReservedBalance' }, operator: 'isTrue' });
  const link = (from: [string, string], to: [string, string]) => (flow = connect(flow, { node: from[0], field: from[1] }, { node: to[0], field: to[1] }));
  link(['call-1', 'res:body.data[].accountId'], ['call-2', 'req:path.accountId']);
  link(['call-1', 'res:body.data[].accountId'], ['call-3', 'req:path.accountId']);
  link(['call-1', 'res:body.data[].accountId'], ['output', 'res:body.accounts[].accountId']);
  link(['call-2', 'res:body.data.available'], ['output', 'res:body.accounts[].available']);
  link(['call-3', 'res:body.data.amount'], ['output', 'res:body.accounts[].reserved']);
  link(['context', 'ctx:request.uri'], ['output', 'res:body.title']);
  return flow;
}

describe('operações de "Para cada" e condição', () => {
  it('cria, preenche e remove um "Para cada", devolvendo as chamadas para posições absolutas', () => {
    let flow = addLoop(emptyFlow(), { node: 'call-1', field: 'res:body.data' }, { x: 400, y: 100 }, size).flow;
    flow = addCall(flow, 'contas', 'getBalances', { x: 900, y: 900 }).flow;
    flow = setCallLoop(flow, 'call-1', 'loop-1', { x: 20, y: 30 });
    expect(flow.calls[0]?.loop).toBe('loop-1');
    flow = resizeNode(flow, 'loop-1', { width: 700, height: 500 });
    expect(flow.layout.sizes['loop-1']).toEqual({ width: 700, height: 500 });

    flow = removeLoop(flow, 'loop-1');
    expect(flow.loops).toEqual([]);
    expect(flow.calls[0]?.loop).toBeUndefined();
    expect(flow.layout.positions).toEqual({ 'call-1': { x: 420, y: 130 } });
    expect(flow.layout.sizes).toEqual({});
  });

  it('remove o "Para cada" e as condições que dependiam de uma chamada removida', () => {
    const flow = removeCall(fanOut(), 'call-1');
    expect(flow.loops).toEqual([]);
    expect(flow.calls.map((c) => [c.id, c.loop])).toEqual([
      ['call-2', undefined],
      ['call-3', undefined],
    ]);
    expect(removeCall(fanOut(), 'call-2').calls.find((c) => c.id === 'call-3')?.guard).toBeUndefined();
  });

  it('põe e tira condições e o resultado do "Para cada"', () => {
    let flow = setGuard(fanOut(), 'call-3', undefined);
    expect(flow.calls.find((c) => c.id === 'call-3')).not.toHaveProperty('guard');
    flow = setLoopTarget(flow, 'loop-1', undefined);
    expect(flow.loops[0]).toEqual({ id: 'loop-1', source: { node: 'call-1', field: 'res:body.data' } });
  });

  it('conta "Para cada" e condições como dependências das etapas', () => {
    expect(Object.fromEntries(callStages(fanOut()))).toEqual({ 'call-1': 1, 'call-2': 2, 'call-3': 3 });
  });
});

describe('validação de "Para cada" e condição', () => {
  it('aceita o fan-out com chamada condicional por item', () => {
    const { diagnostics, pairings } = analyze(fanOut());
    expect(codes(diagnostics, 'error')).toEqual([]);
    // available (number) → available (texto): a ligação converte sozinha, sem perda (D45).
    expect(codes(diagnostics, 'warning')).toEqual([]);
    expect(pairings).toEqual([
      {
        target: { node: 'output', field: 'res:body.accounts' },
        source: { node: 'call-1', field: 'res:body.data' },
        loop: 'loop-1',
        streaming: {
          possible: false,
          enabled: false,
          reasons: ['Há chamadas por item dentro do "Para cada"; na v1, streaming só sem chamadas por item.'],
        },
      },
    ]);
  });

  it('exige os campos obrigatórios do item de uma lista que recebe o resultado', () => {
    let flow = addCall(emptyFlow(), 'contas', 'listAccounts', at).flow;
    flow = addLoop(flow, { node: 'call-1', field: 'res:body.data' }, at, size).flow;
    flow = setLoopTarget(flow, 'loop-1', { node: 'output', field: 'res:body.accounts' });
    expect(codes(analyze(flow).diagnostics, 'warning')).toEqual([
      'target-required-unmapped res:body.title',
      'target-required-unmapped res:body.accounts[].accountId',
      'target-required-unmapped res:body.accounts[].available',
    ]);
  });

  it('recusa campo de item indo para um campo único e resultado por item saindo do "Para cada"', () => {
    let flow = connect(fanOut(), { node: 'call-1', field: 'res:body.data[].type' }, { node: 'output', field: 'res:body.title' });
    expect(codes(analyze(flow).diagnostics, 'error')).toEqual(['array-item-to-scalar']);

    flow = connect(fanOut(), { node: 'call-2', field: 'res:body.data.available' }, { node: 'output', field: 'res:body.title' });
    expect(codes(analyze(flow).diagnostics, 'error')).toEqual(['loop-result-outside']);
  });

  it('confere a condição: campo, operador, valor e escopo', () => {
    const guarded = (guard: Parameters<typeof setGuard>[2]) => codes(analyze(setGuard(fanOut(), 'call-3', guard)).diagnostics, 'error');
    const item = (field: string) => ({ node: 'call-1', field });
    expect(guarded({ field: item('res:body.data[].type'), operator: 'isTrue' })).toEqual(['guard-operator-invalid']);
    expect(guarded({ field: item('res:body.data[].type'), operator: 'equals' })).toEqual(['guard-value-invalid']);
    expect(guarded({ field: item('res:body.data[].type'), operator: 'equals', value: 'OTHER' })).toEqual(['guard-value-invalid']);
    expect(guarded({ field: item('res:body.data[].type'), operator: 'in', value: ['CHECKING', 'SAVINGS'] })).toEqual([]);
    expect(guarded({ field: item('res:body.data'), operator: 'equals', value: 'x' })).toEqual(['guard-operator-invalid']);
    expect(guarded({ field: item('res:body.nada'), operator: 'exists' })).toEqual(['guard-field-missing']);
    expect(guarded({ field: { node: 'output', field: 'res:body.title' }, operator: 'exists' })).toEqual(['guard-direction-invalid']);

    // Condição sobre um campo de item numa chamada fora do "Para cada".
    let flow = addCall(fanOut(), 'contas', 'getBalances', at).flow; // call-4, fora do loop
    flow = setGuard(flow, 'call-4', { field: item('res:body.data[].hasReserved'), operator: 'isTrue' });
    expect(codes(analyze(flow).diagnostics, 'error')).toEqual(['guard-item-outside']);
  });

  it('avisa quando um campo obrigatório vem de uma chamada condicional', () => {
    const flow = connect(fanOut(), { node: 'call-3', field: 'res:body.data.amount' }, { node: 'output', field: 'res:body.accounts[].available' });
    expect(codes(analyze(flow).diagnostics, 'warning')).toEqual(['mapping-maybe-null']);
  });

  it('aponta "Para cada" e listas mal formados', () => {
    let flow = addCall(emptyFlow(), 'contas', 'listAccounts', at).flow;
    flow = addLoop(flow, { node: 'call-1', field: 'res:body.meta' }, at, size).flow;
    flow = addLoop(flow, { node: 'call-1', field: 'res:body.data' }, at, size).flow;
    flow = setLoopTarget(flow, 'loop-2', { node: 'output', field: 'res:body.title' });
    flow = { ...flow, calls: [...flow.calls, { id: 'call-9', apiId: 'contas', operationId: 'getBalances', loop: 'loop-7' }] };
    expect(codes(analyze(flow).diagnostics, 'error')).toEqual(['call-loop-missing', 'loop-source-invalid', 'loop-target-invalid']);
  });

  it('aponta lista de destino com duas origens ou sem nenhuma', () => {
    let flow = connect(fanOut(), { node: 'input', field: 'req:x' }, { node: 'output', field: 'res:body.accounts[].count' });
    flow = addLoop(flow, { node: 'call-1', field: 'res:body.data' }, at, size).flow; // loop-2, mesma origem: ok
    flow = setLoopTarget(flow, 'loop-2', { node: 'output', field: 'res:body.accounts' });
    expect(codes(analyze(flow).diagnostics, 'error')).toEqual(['mapping-field-missing req:x']);

    let lonely = addCall(emptyFlow(), 'contas', 'listAccounts', at).flow;
    lonely = connect(lonely, { node: 'call-1', field: 'res:body.meta.total' }, { node: 'output', field: 'res:body.accounts[].count' });
    expect(codes(analyze(lonely).diagnostics, 'error')).toEqual(['array-target-unpaired res:body.accounts']);
  });
});

describe('streaming (D30)', () => {
  function itemCopy(): Flow {
    let flow = addCall(emptyFlow(), 'contas', 'listAccounts', at).flow;
    flow = connect(flow, { node: 'call-1', field: 'res:body.data[].accountId' }, { node: 'output', field: 'res:body.accounts[].accountId' });
    return flow;
  }

  it('fica ligado por padrão quando a lista vem de uma secundária e só usa os próprios itens', () => {
    const [pairing] = analyze(itemCopy()).pairings;
    expect(pairing).toMatchObject({ source: { node: 'call-1', field: 'res:body.data' }, streaming: { possible: true, enabled: true, reasons: [] } });
    const [off] = analyze(toggleStreaming(itemCopy(), { node: 'output', field: 'res:body.accounts' })).pairings;
    expect(off?.streaming).toEqual({ possible: true, enabled: false, reasons: [] });
  });

  it('explica por que não é possível', () => {
    const sameResponse = connect(itemCopy(), { node: 'call-1', field: 'res:body.meta.total' }, { node: 'output', field: 'res:body.accounts[].count' });
    expect(analyze(sameResponse).pairings[0]?.streaming?.reasons).toEqual([
      'Um item usa um campo da mesma resposta fora da lista; a ordem dos campos no JSON não é garantida.',
    ]);
    expect(analyze(itemCopy(), principalSpec('application/jwt')).pairings[0]?.streaming?.reasons).toEqual([
      'A resposta da principal é assinada (application/jwt).',
    ]);
  });

  it('não liga quando outra chamada ou condição precisa da mesma resposta', () => {
    let flow = addCall(itemCopy(), 'contas', 'getBalances', at).flow; // call-2
    const reason = 'Outra chamada, condição ou "Para cada" usa a mesma resposta; ela precisa ser lida inteira antes.';
    const used = connect(flow, { node: 'call-1', field: 'res:body.data[].accountId' }, { node: 'call-2', field: 'req:path.accountId' });
    expect(analyze(used).pairings.find((p) => p.target.field === 'res:body.accounts')?.streaming?.reasons).toContain(reason);
    flow = setGuard(flow, 'call-2', { field: { node: 'call-1', field: 'res:body.meta.total' }, operator: 'exists' });
    expect(analyze(flow).pairings[0]?.streaming?.reasons).toContain(reason);
  });
});
