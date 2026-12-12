import { describe, expect, it } from 'vitest';
import { addCall, applyOperationRenames, diffOperations, emptyFlow, loadApi, type ApiModel } from '../src/index.ts';

function api(operations: Array<[string, string, string]>): ApiModel {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const [method, path, operationId] of operations) {
    const params = [...path.matchAll(/\{([^}]+)\}/g)].map((m) => ({ name: m[1], in: 'path', required: true, schema: { type: 'string' } }));
    paths[path] = { ...paths[path], [method]: { operationId, parameters: params, responses: {} } };
  }
  return loadApi(JSON.stringify({ openapi: '3.0.3', info: { title: 'X', version: '1' }, paths })).model!;
}

describe('troca de versão de spec', () => {
  const before = api([
    ['get', '/accounts', 'listAccounts'],
    ['get', '/accounts/{accountId}', 'getAccount'],
    ['get', '/accounts/{accountId}/balances', 'getBalances'],
    ['delete', '/accounts/{accountId}', 'deleteAccount'],
  ]);
  const after = api([
    ['get', '/accounts', 'listAccounts'],
    ['get', '/accounts/{id}', 'accountsGetAccount'],
    ['get', '/accounts/{id}/balances', 'getBalances'],
    ['get', '/accounts/{id}/limits', 'getLimits'],
  ]);

  it('casa por operationId e, quando ele muda, por método e path', () => {
    expect(diffOperations(before, after)).toEqual({
      added: ['getLimits'],
      removed: ['deleteAccount'],
      renamed: [{ from: 'getAccount', to: 'accountsGetAccount' }],
    });
  });

  it('atualiza chamadas e, para a principal, as chaves dos fluxos', () => {
    const flow = addCall(emptyFlow(), 'contas', 'getAccount', { x: 0, y: 0 }).flow;
    const other = addCall(emptyFlow(), 'outra', 'getAccount', { x: 0, y: 0 }).flow;
    const renames = diffOperations(before, after).renamed;

    const asSecondary = applyOperationRenames({ op: flow, op2: other }, 'contas', false, renames);
    expect(asSecondary.op?.calls[0]?.operationId).toBe('accountsGetAccount');
    expect(asSecondary.op2?.calls[0]?.operationId).toBe('getAccount');

    const asPrincipal = applyOperationRenames({ getAccount: emptyFlow(), listAccounts: emptyFlow() }, 'contas', true, renames);
    expect(Object.keys(asPrincipal)).toEqual(['accountsGetAccount', 'listAccounts']);
  });
});
