import { describe, expect, it } from 'vitest';
import {
  addCall,
  connect,
  emptyFlow,
  loadApi,
  validateFlow,
  validateProject,
  type ApiModel,
  type Flow,
  type FlowDiagnostic,
} from '../src/index.ts';

function spec(document: Record<string, unknown>): ApiModel {
  return loadApi(JSON.stringify({ openapi: '3.0.3', ...document })).model!;
}

// Main API: GET /summary/{id} → { name!, total!, meta!: { count! }, note }, required X-Trace header.
const principal = spec({
  info: { title: 'Resumo', version: '1' },
  paths: {
    '/summary/{id}': {
      get: {
        operationId: 'getSummary',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': {
            description: 'ok',
            headers: { 'X-Trace': { required: true, schema: { type: 'string' } } },
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name', 'total', 'meta'],
                  properties: {
                    name: { type: 'string' },
                    total: { type: 'integer' },
                    meta: { type: 'object', required: ['count'], properties: { count: { type: 'integer' } } },
                    note: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
});

// Secondary API: GET /clients/{clientId} → { fullName, status (enum), contact: { email } }.
const core = spec({
  info: { title: 'Core', version: '1' },
  paths: {
    '/clients/{clientId}': {
      get: {
        operationId: 'getClient',
        parameters: [
          { name: 'clientId', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'X-Debug', in: 'header', schema: { type: 'string' } },
        ],
        responses: {
          '200': {
            description: 'ok',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    fullName: { type: 'string' },
                    status: { type: 'string', enum: ['ACTIVE', 'CLOSED'] },
                    contact: { type: 'object', properties: { email: { type: 'string' } } },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
});

const models = new Map<string, ApiModel | undefined>([
  ['resumo', principal],
  ['core', core],
]);

function validate(flow: Flow, flowKey = 'getSummary', withPrincipal = true): FlowDiagnostic[] {
  return validateFlow({ flowKey, flow, models, ...(withPrincipal ? { principal: { apiId: 'resumo', model: principal } } : {}) });
}

function summary(diagnostics: FlowDiagnostic[]): string[] {
  return diagnostics.map((d) => `${d.severity}:${d.code}${d.field ? ` ${d.field}` : ''}`);
}

const withCall = () => addCall(emptyFlow(), 'core', 'getClient', { x: 0, y: 0 }).flow;
const link = (flow: Flow, from: [string, string], to: [string, string]) =>
  connect(flow, { node: from[0], field: from[1] }, { node: to[0], field: to[1] });

describe('flow validation', () => {
  it('reports the whole output and the required headers in an empty flow', () => {
    expect(summary(validate(emptyFlow()))).toEqual([
      'warning:target-required-unmapped res:body',
      'warning:target-required-unmapped res:header.X-Trace',
    ]);
  });

  it('reports a required call input with no source and an unused response', () => {
    expect(summary(validate(withCall())).filter((s) => !s.includes('target-required'))).toEqual([
      'warning:call-input-unmapped req:path.clientId',
      'info:call-output-unused',
    ]);
  });

  it('requires the required fields of an object linked only in part', () => {
    let flow = link(withCall(), ['input', 'req:path.id'], ['call-1', 'req:path.clientId']);
    flow = link(flow, ['call-1', 'res:body.fullName'], ['output', 'res:body.name']);
    expect(summary(validate(flow))).toEqual([
      'warning:target-required-unmapped res:body.total',
      'warning:target-required-unmapped res:body.meta',
      'warning:target-required-unmapped res:header.X-Trace',
    ]);
  });

  it('treats an object linked as a whole as covered and warns about conversions', () => {
    let flow = link(withCall(), ['input', 'req:path.id'], ['call-1', 'req:path.clientId']);
    flow = link(flow, ['call-1', 'res:body.fullName'], ['output', 'res:body.name']);
    flow = link(flow, ['call-1', 'res:body.status'], ['output', 'res:body.total']);
    flow = link(flow, ['call-1', 'res:body.contact'], ['output', 'res:body.meta']);
    flow = link(flow, ['context', 'ctx:request.uri'], ['output', 'res:header.X-Trace']);
    expect(summary(validate(flow))).toEqual(['warning:mapping-needs-conversion', 'info:mapping-whole-object']);
  });

  it('reports fields that no longer exist, wrong direction and missing nodes', () => {
    let flow = link(withCall(), ['call-1', 'res:body.sumiu'], ['output', 'res:body.name']);
    flow = link(flow, ['output', 'res:body.total'], ['call-1', 'req:path.clientId']);
    flow = link(flow, ['call-9', 'res:body'], ['output', 'res:body.meta']);
    const codes = summary(validate(flow)).filter((s) => s.startsWith('error'));
    expect(codes).toEqual([
      'error:mapping-field-missing res:body.sumiu',
      'error:mapping-direction-invalid',
      'error:mapping-node-missing',
    ]);
  });

  it('reports a duplicate target and a cycle in hand-edited files', () => {
    const base = addCall(withCall(), 'core', 'getClient', { x: 0, y: 0 }).flow;
    const flow: Flow = {
      ...base,
      mappings: [
        { id: 'a', source: { node: 'call-1', field: 'res:body.fullName' }, target: { node: 'call-2', field: 'req:path.clientId' } },
        { id: 'b', source: { node: 'call-2', field: 'res:body.fullName' }, target: { node: 'call-1', field: 'req:path.clientId' } },
        { id: 'c', source: { node: 'input', field: 'req:path.id' }, target: { node: 'call-1', field: 'req:path.clientId' } },
      ],
    };
    const errors = summary(validate(flow)).filter((s) => s.startsWith('error'));
    expect(errors).toEqual(['error:mapping-target-duplicate req:path.clientId', 'error:flow-cycle', 'error:flow-cycle']);
  });

  it('reports calls to APIs or operations that no longer exist', () => {
    const flow: Flow = {
      ...emptyFlow(),
      calls: [
        { id: 'call-1', apiId: 'sumiu', operationId: 'x' },
        { id: 'call-2', apiId: 'core', operationId: 'getRemoved' },
      ],
    };
    expect(summary(validate(flow)).filter((s) => s.startsWith('error'))).toEqual([
      'error:call-api-missing',
      'error:call-operation-missing',
    ]);
  });

  it('reports a flow without a main API or for an operation that disappeared', () => {
    expect(summary(validate(emptyFlow(), 'getSummary', false))).toEqual(['error:flow-principal-missing']);
    expect(summary(validate(emptyFlow(), 'getOld'))).toEqual(['error:flow-operation-missing']);
  });

  it('validates every flow in the project', () => {
    const diagnostics = validateProject(
      {
        apis: [
          { id: 'resumo', fileName: 'r.yaml', text: 'r' },
          { id: 'core', fileName: 'c.yaml', text: 'c' },
        ],
        principalId: 'resumo',
        flows: { getSummary: emptyFlow(), getOld: emptyFlow() },
      },
      (api) => models.get(api.id),
    );
    expect(diagnostics.map((d) => `${d.flow}:${d.code}`)).toEqual([
      'getSummary:target-required-unmapped',
      'getSummary:target-required-unmapped',
      'getOld:flow-operation-missing',
    ]);
  });
});
