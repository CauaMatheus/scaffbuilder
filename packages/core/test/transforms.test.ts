import { describe, expect, it } from 'vitest';
import {
  addCall,
  addTransform,
  analyzeFlow,
  callStages,
  connect,
  emptyFlow,
  loadApi,
  parseProject,
  serializeProject,
  setGuard,
  setTransformInputs,
  updateTransform,
  type ApiModel,
  type Flow,
  type FlowDiagnostic,
} from '../src/index.ts';

const object = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', required, properties });
const json = (schema: unknown) => ({ '200': { description: 'ok', content: { 'application/json': { schema } } } });

// Principal: GET /contas?limite → { total, contas: [{ id, tipo (enum A/B), saldo (number), aberta (date) }] }
const principal = loadApi(
  JSON.stringify({
    openapi: '3.0.3',
    info: { title: 'Principal', version: '1' },
    paths: {
      '/contas': {
        get: {
          operationId: 'listar',
          parameters: [{ name: 'limite', in: 'query', schema: { type: 'string' } }],
          responses: json(
            object(
              {
                total: { type: 'integer' },
                rotulo: { type: 'string' },
                contas: {
                  type: 'array',
                  items: object({
                    id: { type: 'string' },
                    tipo: { type: 'string', enum: ['A', 'B'] },
                    saldo: { type: 'number' },
                    aberta: { type: 'string', format: 'date' },
                  }),
                },
              },
              ['contas'],
            ),
          ),
        },
      },
    },
  }),
).model!;

// Secundária: GET /contas → { contas: [{ id, tipo (enum X/Y/Z), saldo (string) }] }; GET /contas/{id}
const banco = loadApi(
  JSON.stringify({
    openapi: '3.0.3',
    info: { title: 'Banco', version: '1' },
    paths: {
      '/contas': {
        get: {
          operationId: 'contas',
          responses: json(
            object({
              contas: { type: 'array', items: object({ id: { type: 'string' }, tipo: { type: 'string', enum: ['X', 'Y', 'Z'] }, saldo: { type: 'string' } }) },
            }),
          ),
        },
      },
      '/contas/{id}': {
        get: {
          operationId: 'conta',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: json(object({ id: { type: 'string' } })),
        },
      },
    },
  }),
).model!;

const at = { x: 0, y: 0 };

function analyze(flow: Flow) {
  return analyzeFlow({
    flowKey: 'listar',
    flow,
    principal: { apiId: 'principal', model: principal },
    models: new Map<string, ApiModel | undefined>([
      ['principal', principal],
      ['banco', banco],
    ]),
  });
}

function messages(diagnostics: FlowDiagnostic[], severity: FlowDiagnostic['severity']): string[] {
  return diagnostics.filter((d) => d.severity === severity).map((d) => d.message);
}

/** call-1 lista as contas; transform-1 converte um campo do item e vai para a saída. */
function withTransform(fn: Parameters<typeof addTransform>[1]): Flow {
  let flow = addCall(emptyFlow(), 'banco', 'contas', at).flow;
  flow = addTransform(flow, fn, at).flow;
  flow = connect(flow, { node: 'call-1', field: 'res:body.contas[].id' }, { node: 'output', field: 'res:body.contas[].id' });
  return flow;
}

describe('transformações (D10, D42)', () => {
  it('converte sozinha na ligação quando os tipos são diferentes (D45)', () => {
    let flow = addCall(emptyFlow(), 'banco', 'contas', at).flow;
    flow = connect(flow, { node: 'call-1', field: 'res:body.contas[].saldo' }, { node: 'output', field: 'res:body.contas[].saldo' });
    const { diagnostics, pairings } = analyze(flow);
    expect(messages(diagnostics, 'warning')).toEqual([]);
    expect(messages(diagnostics, 'info')).toContain(
      'res:body.contas[].saldo → res:body.contas[].saldo converte string em number; se o valor não servir, é erro de quem mandou o dado.',
    );
    expect(pairings.map((p) => p.source.field)).toEqual(['res:body.contas']);
  });

  it('pede uma transformação quando a ligação não converte sozinha, como enums com valores diferentes', () => {
    let flow = addCall(emptyFlow(), 'banco', 'contas', at).flow;
    flow = connect(flow, { node: 'call-1', field: 'res:body.contas[].tipo' }, { node: 'output', field: 'res:body.contas[].tipo' });
    expect(messages(analyze(flow).diagnostics, 'warning')).toEqual([
      'res:body.contas[].tipo → res:body.contas[].tipo não converte sozinha (ContasResponse200ContasItemTipo para ListarResponse200ContasItemTipo): use uma transformação, a tabela de valores (D42). Sem ela, o campo sai nulo com TODO.',
    ]);
  });

  it('migra o antigo "Converter" para uma ligação direta', () => {
    const text = JSON.stringify({
      format: 'scaffbuilder-project',
      formatVersion: 6,
      apis: [],
      flows: {
        listar: {
          transforms: [{ id: 'transform-1', fn: 'convert', to: 'integer' }],
          mappings: [
            { source: { node: 'call-1', field: 'res:body.contas[].saldo' }, target: { node: 'transform-1', field: 'in:valor' } },
            { source: { node: 'transform-1', field: 'out:valor' }, target: { node: 'output', field: 'res:body.contas[].saldo' } },
          ],
          layout: { positions: { 'transform-1': { x: 1, y: 2 } } },
        },
      },
    });
    const parsed = parseProject(text);
    if (!parsed.ok) throw new Error(parsed.error);
    const flow = parsed.project.flows.listar!;
    expect(flow.transforms).toEqual([]);
    expect(flow.mappings.map((m) => `${m.source.node} ${m.source.field} → ${m.target.node} ${m.target.field}`)).toEqual([
      'call-1 res:body.contas[].saldo → output res:body.contas[].saldo',
    ]);
    expect(flow.layout.positions).toEqual({});
    expect(parsed.warnings[0]).toContain('viraram ligações diretas');
  });

  it('exige que a tabela de valores cubra todos os valores de origem (D42)', () => {
    let flow = withTransform('enumTable');
    flow = connect(flow, { node: 'call-1', field: 'res:body.contas[].tipo' }, { node: 'transform-1', field: 'in:valor' });
    flow = connect(flow, { node: 'transform-1', field: 'out:valor' }, { node: 'output', field: 'res:body.contas[].tipo' });
    flow = updateTransform(flow, 'transform-1', { table: { X: 'A', Y: 'C' } });
    expect(messages(analyze(flow).diagnostics, 'error')).toEqual([
      'Tabela de valores (transform-1): faltam na tabela os valores Z (D42).',
      'Tabela de valores (transform-1): Y → C aponta para valor que não existe no destino.',
    ]);
    flow = updateTransform(flow, 'transform-1', { table: { X: 'A', Y: 'B', Z: 'B' } });
    expect(messages(analyze(flow).diagnostics, 'error')).toEqual([]);
  });

  it('confere o valor de uma constante pelo tipo do campo que a recebe', () => {
    let flow = addTransform(emptyFlow(), 'constant', at).flow;
    flow = connect(flow, { node: 'transform-1', field: 'out:valor' }, { node: 'output', field: 'res:body.total' });
    flow = updateTransform(flow, 'transform-1', { value: 'muitos' });
    expect(messages(analyze(flow).diagnostics, 'error')).toEqual(['Constante (transform-1): "muitos" não é um número inteiro.']);
    flow = updateTransform(flow, 'transform-1', { value: '42' });
    expect(messages(analyze(flow).diagnostics, 'error')).toEqual([]);
  });

  it('não deixa um campo de item ir para um campo único só porque passou por uma transformação', () => {
    let flow = addCall(emptyFlow(), 'banco', 'contas', at).flow;
    flow = addTransform(flow, 'concat', at).flow;
    flow = connect(flow, { node: 'call-1', field: 'res:body.contas[].id' }, { node: 'transform-1', field: 'in:1' });
    flow = connect(flow, { node: 'transform-1', field: 'out:valor' }, { node: 'output', field: 'res:body.rotulo' });
    expect(analyze(flow).diagnostics.map((d) => d.code)).toContain('array-item-to-scalar');
  });

  it('faz a chamada depender da que alimenta a transformação, e o streaming ver esse uso', () => {
    let flow = withTransform('default');
    flow = updateTransform(flow, 'transform-1', { value: '0' });
    flow = addCall(flow, 'banco', 'conta', at).flow; // call-2
    flow = connect(flow, { node: 'call-1', field: 'res:body.contas[].saldo' }, { node: 'transform-1', field: 'in:valor' });
    flow = connect(flow, { node: 'transform-1', field: 'out:valor' }, { node: 'call-2', field: 'req:path.id' });
    expect(callStages(flow).get('call-2')).toBe(2);
    expect(analyze(flow).pairings[0]?.streaming?.reasons).toContain(
      'Outra chamada, condição ou "Para cada" usa a mesma resposta; ela precisa ser lida inteira antes.',
    );
  });

  it('aponta entrada inexistente, ciclo entre transformações e condição sobre a saída', () => {
    let flow = addTransform(emptyFlow(), 'default', at).flow;
    flow = addTransform(flow, 'default', at).flow;
    flow = connect(flow, { node: 'transform-1', field: 'out:valor' }, { node: 'transform-2', field: 'in:valor' });
    flow = connect(flow, { node: 'transform-2', field: 'out:valor' }, { node: 'transform-1', field: 'in:valor' });
    flow = connect(flow, { node: 'input', field: 'req:query.limite' }, { node: 'transform-2', field: 'in:outra' });
    flow = addCall(flow, 'banco', 'contas', at).flow;
    flow = setGuard(flow, 'call-1', { field: { node: 'transform-1', field: 'out:valor' }, operator: 'exists' });
    const codes = analyze(flow).diagnostics.filter((d) => d.severity === 'error').map((d) => d.code);
    expect(codes).toEqual(expect.arrayContaining(['flow-cycle', 'mapping-field-missing', 'guard-transform-unsupported']));
  });

  it('renomeia e remove entradas levando as ligações junto', () => {
    let flow = addTransform(emptyFlow(), 'code', at).flow;
    flow = setTransformInputs(flow, 'transform-1', ['a', 'b']);
    flow = connect(flow, { node: 'input', field: 'req:query.limite' }, { node: 'transform-1', field: 'in:a' });
    flow = connect(flow, { node: 'context', field: 'ctx:now' }, { node: 'transform-1', field: 'in:b' });
    flow = setTransformInputs(flow, 'transform-1', ['limite'], { limite: 'a' });
    expect(flow.mappings.map((m) => m.target.field)).toEqual(['in:limite']);
  });

  it('guarda as transformações no arquivo de projeto (formato 6)', () => {
    let flow = addTransform(emptyFlow(), 'formatNumber', at).flow;
    flow = updateTransform(flow, 'transform-1', { decimals: 3 });
    const text = serializeProject({ apis: [], flows: { listar: flow } });
    const parsed = parseProject(text);
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.project.flows.listar?.transforms).toEqual([{ id: 'transform-1', fn: 'formatNumber', decimals: 3, rounding: 'HALF_EVEN' }]);
    expect(parsed.project.flows.listar?.nextTransform).toBe(2);
  });
});
