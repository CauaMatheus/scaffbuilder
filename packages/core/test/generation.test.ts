import { describe, expect, it } from 'vitest';
import { accountsScenario, hasAccountsSpec, resumoScenario } from '../../../fixtures/scenarios/index.ts';
import {
  addLoop,
  buildPlan,
  crc32,
  createZip,
  generateProject,
  utf8,
  type ArtifactGenerator,
  type GeneratedFile,
  type GenerationPlan,
  type GeneratorFactory,
} from '../src/index.ts';

function planOf(scenario = resumoScenario()): GenerationPlan {
  const { plan } = buildPlan(scenario.project, scenario.modelOf);
  if (!plan) throw new Error('sem plano');
  return plan;
}

describe('plano de geração', () => {
  it('agrupa os endpoints da principal por tag e marca os que não têm fluxo (D11, D22)', () => {
    const plan = planOf();
    expect(plan.principal.codeName).toBe('resumo-financeiro');
    expect(plan.principal.groups).toEqual([
      { name: 'Resumo', operations: ['resumirContas', 'listarLancamentosDaConta'] },
      { name: 'saude', operations: ['verificarSaude'] },
    ]);
    expect(plan.endpoints.map((e) => [e.operationId, e.implemented])).toEqual([
      ['resumirContas', true],
      ['listarLancamentosDaConta', true],
      ['verificarSaude', false],
    ]);
    expect(plan.principal.errorType).toBe('RespostaErro');
  });

  it('ordena as chamadas por etapa e põe o "Para cada" como uma unidade (D6, D9)', () => {
    const resumo = planOf().endpoints[0]!;
    expect(resumo.calls.map((c) => [c.id, c.stage, c.loop ?? null])).toEqual([
      ['call-1', 1, null],
      ['call-2', 2, 'loop-1'],
      ['call-3', 2, 'loop-1'],
    ]);
    expect(resumo.stages).toEqual([[{ kind: 'call', id: 'call-1' }], [{ kind: 'loop', id: 'loop-1' }]]);
    expect(resumo.loops).toEqual([
      {
        id: 'loop-1',
        source: { node: 'call-1', field: 'res:body.contas' },
        target: { node: 'output', field: 'res:body.contas' },
        stages: [['call-2', 'call-3']],
        concurrency: 10,
      },
    ]);
  });

  it('lista só as operações chamadas e, com projeção, só os campos usados (D31)', () => {
    const [client] = planOf().clients;
    expect(client?.operations).toEqual(['listarContas', 'consultarSaldos', 'consultarLimites', 'listarLancamentos']);
    expect(client?.types).toEqual([
      { name: 'Conta', properties: ['id', 'tipo'] },
      { name: 'Lancamento', properties: ['dataHora', 'descricao', 'id', 'natureza', 'valor'] },
      { name: 'LancamentoNatureza', properties: 'all' },
      { name: 'Limites', properties: ['chequeEspecial'] },
      { name: 'ListaContas', properties: ['contas'] },
      { name: 'ListaLancamentos', properties: ['lancamentos'] },
      { name: 'Saldos', properties: ['atualizadoEm', 'disponivel'] },
      { name: 'TipoConta', properties: 'all' },
      { name: 'Valor', properties: ['moeda', 'valor'] },
    ]);
    expect(client?.settings).toMatchObject({ codeName: 'core-bancario', auth: { kind: 'clientCredentials' } });
  });

  it('gera os DTOs completos quando a projeção está desligada', () => {
    const scenario = resumoScenario();
    scenario.project.apis[1]!.settings = { projection: 'full' };
    const types = planOf(scenario).clients[0]!.types;
    expect(types.every((t) => t.properties === 'all')).toBe(true);
    expect(types.map((t) => t.name)).toContain('Instituicao');
  });

  it('bloqueia "Para cada" dentro de outra lista e erros de validação', () => {
    const scenario = resumoScenario();
    const flow = scenario.project.flows.resumirContas!;
    scenario.project.flows.resumirContas = addLoop(flow, { node: 'call-2', field: 'res:body.disponivel' }, { x: 0, y: 0 }, { width: 1, height: 1 }).flow;
    const codes = buildPlan(scenario.project, scenario.modelOf).diagnostics.filter((d) => d.severity === 'error').map((d) => d.code);
    expect(codes).toEqual(['loop-source-invalid', 'generation-nested-loop']);
  });

  it('não monta plano sem principal', () => {
    const scenario = resumoScenario();
    delete scenario.project.principalId;
    expect(buildPlan(scenario.project, scenario.modelOf)).toEqual({
      diagnostics: [{ severity: 'error', code: 'generation-principal-missing', message: 'Escolha a API principal antes de gerar.' }],
    });
  });

  it.runIf(hasAccountsSpec())('monta o cenário A do D40 com o Accounts do Open Finance', () => {
    const plan = planOf(accountsScenario());
    expect(plan.principal.errorType).toBe('ResponseErrorMetaSingle');
    expect(plan.endpoints.filter((e) => e.implemented).map((e) => e.operationId)).toEqual(['accountsGetAccounts', 'accountsGetAccountsAccountIdBalances']);
    expect(plan.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });
});

describe('geração com uma Factory', () => {
  const part = (files: GeneratedFile[]): ArtifactGenerator<string> => ({ generate: () => files });
  const factory = (files: Record<string, GeneratedFile[]>): GeneratorFactory<{ x: number }, string> => ({
    id: 'teste',
    label: 'Teste',
    defaultOptions: () => ({ x: 1 }),
    normalizeOptions: () => ({ x: 1 }),
    createContext: (_plan, options, report) => {
      report.add({ severity: 'info', code: 'teste', message: `opção ${options.x}` });
      return 'contexto';
    },
    createModelGenerator: () => part(files.model ?? []),
    createClientGenerator: () => part(files.client ?? []),
    createEndpointGenerator: () => part([]),
    createServiceGenerator: () => part([]),
    createMapperGenerator: () => part([]),
    createProjectGenerator: () => part(files.project ?? []),
  });

  it('junta os arquivos das partes em ordem de caminho', () => {
    const result = generateProject(planOf(), factory({ project: [{ path: 'pom.xml', content: '' }], model: [{ path: 'a/B.java', content: '' }] }), { x: 1 });
    expect(result.files.map((f) => f.path)).toEqual(['a/B.java', 'pom.xml']);
    expect(result.blocked).toBe(false);
    expect(result.diagnostics.at(-1)).toEqual({ severity: 'info', code: 'teste', message: 'opção 1' });
  });

  it('bloqueia caminhos repetidos e planos com erro', () => {
    const repeated = generateProject(planOf(), factory({ model: [{ path: 'x', content: '' }], client: [{ path: 'x', content: '' }] }), { x: 1 });
    expect(repeated).toMatchObject({ files: [], blocked: true });
    expect(repeated.diagnostics.at(-1)?.code).toBe('generation-duplicate-path');

    const plan = planOf();
    plan.diagnostics.push({ severity: 'error', code: 'x', message: 'x' });
    expect(generateProject(plan, factory({ model: [{ path: 'x', content: '' }] }), { x: 1 })).toMatchObject({ files: [], blocked: true });
  });
});

describe('zip', () => {
  it('é determinístico e tem os arquivos com o CRC certo', () => {
    const files = [
      { path: 'src/Olá.java', content: 'class Olá {}\n' },
      { path: 'pom.xml', content: '<project/>' },
    ];
    const zip = createZip(files);
    expect(createZip(files)).toEqual(zip);

    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    const end = zip.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);
    let offset = view.getUint32(end + 16, true);
    const entries: Array<[string, number]> = [];
    for (let i = 0; i < 2; i++) {
      const nameLength = view.getUint16(offset + 28, true);
      const name = new TextDecoder().decode(zip.subarray(offset + 46, offset + 46 + nameLength));
      entries.push([name, view.getUint32(offset + 16, true)]);
      offset += 46 + nameLength;
    }
    expect(entries).toEqual(files.map((f) => [f.path, crc32(utf8(f.content))]));
    expect(utf8('ção')).toEqual(new TextEncoder().encode('ção'));
  });
});
