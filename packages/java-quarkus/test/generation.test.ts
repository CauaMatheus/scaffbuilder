import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { accountsScenario, casosScenario, hasAccountsSpec, resumoScenario, type Scenario } from '../../../fixtures/scenarios/index.ts';
import {
  addTransform,
  buildPlan,
  connect,
  createZip,
  toggleStreaming,
  updateTransform,
  generateProject,
  loadApi,
  PROJECT_FORMAT,
  PROJECT_FORMAT_VERSION,
  type GenerationResult,
  type ProjectFile,
} from '../../core/src/index.ts';
import { javaQuarkusFactory, type JavaOptions } from '../src/index.ts';

const snapshots = join(dirname(fileURLToPath(import.meta.url)), '__snapshots__');

function generate(scenario: Scenario, options: Partial<JavaOptions> = {}): GenerationResult {
  const { plan } = buildPlan(scenario.project, scenario.modelOf);
  if (!plan) throw new Error('sem plano');
  return generateProject(plan, javaQuarkusFactory, { ...javaQuarkusFactory.defaultOptions(plan), ...options });
}

function file(result: GenerationResult, suffix: string): string {
  const found = result.files.find((f) => f.path.endsWith(suffix));
  if (!found) throw new Error(`sem ${suffix}: ${result.files.map((f) => f.path).join(', ')}`);
  return found.content;
}

async function snapshot(name: string, result: GenerationResult) {
  for (const f of result.files) await expect(f.content).toMatchFileSnapshot(join(snapshots, name, f.path));
  await expect(`${result.files.map((f) => f.path).join('\n')}\n`).toMatchFileSnapshot(join(snapshots, `${name}.files.txt`));
  const notes = result.diagnostics.map((d) => `${d.severity} ${d.code}${d.flow ? ` [${d.flow}]` : ''}${d.api ? ` [${d.api}]` : ''} ${d.message}`);
  await expect(`${notes.join('\n')}\n`).toMatchFileSnapshot(join(snapshots, `${name}.diagnostics.txt`));
}

describe('cenários de referência (D40)', () => {
  it('gera o Resumo financeiro sobre o Core Bancário', async () => {
    const result = generate(resumoScenario());
    expect(result.blocked).toBe(false);
    await snapshot('resumo', result);
  });

  it('organiza por funcionalidade quando pedido (D21)', async () => {
    const result = generate(resumoScenario(), { layout: 'feature' });
    await expect(`${result.files.map((f) => f.path).join('\n')}\n`).toMatchFileSnapshot(join(snapshots, 'resumo-feature.files.txt'));
  });

  it.runIf(hasAccountsSpec())('gera o Accounts 2.5.1 sobre o Core Bancário', async () => {
    const result = generate(accountsScenario());
    expect(result.blocked).toBe(false);
    await snapshot('accounts', result);
  });

  it('é determinístico (D3)', () => {
    const first = generate(resumoScenario());
    const second = generate(resumoScenario());
    expect(second.files).toEqual(first.files);
    expect(createZip(second.files)).toEqual(createZip(first.files));
  });
});

describe('opções e arquivos iniciais (D4)', () => {
  it('bloqueia opções inválidas', () => {
    const result = generate(resumoScenario(), { basePackage: 'Com.Exemplo', groupId: 'class.x', artifactId: 'Meu App' });
    expect(result.blocked).toBe(true);
    expect(result.diagnostics.filter((d) => d.code === 'java-option-invalid')).toHaveLength(3);
  });

  it('sem arquivos iniciais, só escreve em src/generated', () => {
    const result = generate(resumoScenario(), { includeInitialFiles: false });
    expect(result.files.every((f) => f.path.startsWith('src/generated/'))).toBe(true);
    expect(result.files.some((f) => f.path === 'src/generated/scaffbuilder.json')).toBe(true);
  });

  it('nunca escreve segredos: a config pede variáveis de ambiente (D14)', () => {
    const scenario = resumoScenario();
    scenario.project.apis[1]!.settings = { auth: { kind: 'basic' } };
    const config = file(generate(scenario), 'microprofile-config.properties');
    expect(config).toContain('scaffbuilder.clients.core-bancario.username=${CORE_BANCARIO_USERNAME}');
    expect(config).toContain('scaffbuilder.clients.core-bancario.password=${CORE_BANCARIO_PASSWORD}');
  });
});

describe('tipos e nomes difíceis (D18, D22, D24, D36)', () => {
  it('gera enums, uniões, herança e validação como decidido', async () => {
    const result = generate(casosScenario());
    expect(result.blocked).toBe(false);
    await snapshot('casos', result);
    expect(result.diagnostics.map((d) => d.message)).toContain('O pattern de Casos difíceis - API fictícia › Caso.livre foi ignorado: [^] (qualquer caractere) não existe em Java (D36).');
  });
});

function generateSpec(spec: Record<string, unknown>): GenerationResult {
  const text = JSON.stringify(spec);
  const project: ProjectFile = { format: PROJECT_FORMAT, formatVersion: PROJECT_FORMAT_VERSION, apis: [{ id: 'spec', fileName: 'spec.json', text }], principalId: 'spec', flows: {} };
  const { plan } = buildPlan(project, () => loadApi(text).model);
  if (!plan) throw new Error('sem plano');
  return generateProject(plan, javaQuarkusFactory, { ...javaQuarkusFactory.defaultOptions(plan), includeInitialFiles: false });
}

describe('parâmetros do resource (D49)', () => {
  const spec = {
    openapi: '3.0.3',
    info: { title: 'Nomes', version: '1.0.0' },
    paths: {
      '/itens/{id}': {
        get: {
          operationId: 'lerItem',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'hashCode', in: 'query', schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'ok', content: { 'application/json': { schema: { $ref: '#/components/schemas/Item' } } } } },
        },
      },
    },
    components: { schemas: { Item: { type: 'object', properties: { toString: { type: 'string' } } } } },
  };

  it('junta path, query e header num record lido com @BeanParam', () => {
    const result = generateSpec(spec);
    const params = file(result, '/api/params/LerItemParams.java');
    expect(params).toContain('public record LerItemParams(');
    expect(params).toContain('@PathParam("id")');
    expect(file(result, '/api/ItensResource.java')).toContain('public RestResponse<ItemDTO> lerItem(@Valid @BeanParam LerItemParams params, @Context UriInfo uriInfo) {');
  });

  it('passa o record ao service, aos hooks e ao mapper que usa um parâmetro', () => {
    const scenario = resumoScenario();
    const flows = scenario.project.flows;
    flows.listarLancamentosDaConta = connect(flows.listarLancamentosDaConta!, { node: 'input', field: 'req:path.contaId' }, { node: 'output', field: 'res:body.itens[].descricao' });
    const result = generate(scenario);
    expect(result.blocked).toBe(false);
    const service = file(result, '/service/ResumoService.java');
    expect(service).toContain('public RestResponse<StreamingOutput> listarLancamentosDaConta(RequestContext context, ListarLancamentosDaContaParams params) {');
    // Com streaming (D30), quem usa o parâmetro é o mapper de cada item.
    expect(service).toContain('mapper.listarLancamentosDaContaItem(item, params)');
    const mapper = file(result, '/mapper/ResumoMapper.java');
    expect(mapper).toContain('ListarLancamentosDaContaParams params');
    expect(mapper).toContain('params.contaId()');
    expect(file(result, '/service/ResumoHooks.java')).toContain('ResumirContasParams params,');
    expect(file(result, '/api/ResumoResource.java')).toContain('return service.listarLancamentosDaConta(context, params);');
  });

  it('não dá a um componente de record o nome de um método de Object', () => {
    const result = generateSpec(spec);
    expect(file(result, '/api/params/LerItemParams.java')).toContain('String hashCode2');
    expect(file(result, '/service/ItensHooks.java')).toContain('LerItemParams params');
    const item = file(result, '/ItemDTO.java');
    expect(item).toContain('@JsonProperty("toString")');
    expect(item).toContain('String toString2');
  });
});

/** Resumo com uma cadeia de transformações sobre um dado da secundária, dentro do streaming. */
function chainedTransforms(): Scenario {
  const scenario = resumoScenario();
  let flow = scenario.project.flows.listarLancamentosDaConta!;
  flow = addTransform(flow, 'formatNumber', { x: 0, y: 0 }).flow; // transform-1
  flow = updateTransform(flow, 'transform-1', { decimals: 0, rounding: 'HALF_UP' });
  flow = connect(flow, { node: 'call-1', field: 'res:body.lancamentos[].descricao' }, { node: 'transform-1', field: 'in:valor' });
  flow = connect(flow, { node: 'transform-1', field: 'out:valor' }, { node: 'output', field: 'res:body.itens[].descricao' });
  scenario.project.flows.listarLancamentosDaConta = flow;
  return scenario;
}

describe('transformações (D10, D42)', () => {
  it('manda a falha de leitura de um dado da secundária para a tabela de erros dela', () => {
    const result = generate(chainedTransforms());
    expect(result.blocked).toBe(false);
    expect(file(result, '/mapper/ResumoMapper.java')).toContain(
      'Transforms.formatNumber(Transforms.convert(Nulls.get(item, v -> v.descricao()), t -> new BigDecimal(t.trim()), CoreBancarioErrors::failure), 0, RoundingMode.HALF_UP)',
    );
  });

  it('converte na ligação quando os tipos são diferentes, com a falha indo para quem mandou o dado (D45)', () => {
    const mapper = file(generate(casosScenario()), '/mapper/CasosMapper.java');
    expect(mapper).toContain('Transforms.convert(Nulls.get(body, v -> v.texto()), t -> Integer.valueOf(t.trim()), ApiException::invalidInput)');
  });

  it('bloqueia código livre escrito em outra linguagem (D10)', () => {
    const scenario = casosScenario();
    const flow = scenario.project.flows.criarCaso!;
    const code = flow.transforms.find((t) => t.fn === 'code')!.id;
    scenario.project.flows.criarCaso = updateTransform(flow, code, { language: 'kotlin' });
    const result = generate(scenario);
    expect(result.blocked).toBe(true);
    expect(result.diagnostics.map((d) => d.code)).toContain('java-transform-language');
  });
});

describe('qualidade do código gerado', () => {
  it('não deixa imports sem uso', () => {
    const scenarios = [resumoScenario(), casosScenario(), ...(hasAccountsSpec() ? [accountsScenario()] : [])];
    const unused: string[] = [];
    for (const scenario of scenarios) {
      for (const f of generate(scenario).files.filter((f) => f.path.endsWith('.java'))) {
        const lines = f.content.split('\n');
        const code = lines.filter((l) => !l.startsWith('import ')).join('\n');
        for (const line of lines.filter((l) => l.startsWith('import '))) {
          const simple = line.slice(0, -1).split('.').pop()!;
          if (!new RegExp(`\\b${simple}\\b`).test(code)) unused.push(`${f.path}: ${simple}`);
        }
      }
    }
    expect(unused).toEqual([]);
  });
});

describe('streaming (D30)', () => {
  it('lê e escreve a lista item a item quando o núcleo permite', () => {
    const result = generate(resumoScenario());
    const service = file(result, '/service/ResumoService.java');
    expect(service).toContain('public RestResponse<StreamingOutput> listarLancamentosDaConta(');
    expect(service).toContain('coreBancario.listarLancamentosStream(');
    expect(service).toContain('jsonStreams.reader(call1Stream, CoreBancarioErrors::failure, "lancamentos")');
    expect(service).toContain('jsonStreams.writer(output, "itens")');
    expect(file(result, '/client/corebancario/CoreBancarioClient.java')).toContain('InputStream listarLancamentosStream(');
    expect(file(result, '/service/ResumoHooks.java')).toContain('LancamentoDTO listarLancamentosDaContaItem(');
    expect(file(result, '/api/ResumoResource.java')).toContain('public RestResponse<StreamingOutput> listarLancamentosDaConta(');
    expect(result.files.some((f) => f.path.endsWith('/shared/JsonStreams.java'))).toBe(true);
  });

  it('monta a lista em memória quando a pessoa desliga o streaming', () => {
    const scenario = resumoScenario();
    const flows = scenario.project.flows;
    flows.listarLancamentosDaConta = toggleStreaming(flows.listarLancamentosDaConta!, { node: 'output', field: 'res:body.itens' });
    const result = generate(scenario);
    expect(file(result, '/service/ResumoService.java')).toContain('public RestResponse<LancamentosDTO> listarLancamentosDaConta(');
    expect(result.files.some((f) => f.path.endsWith('/shared/JsonStreams.java'))).toBe(false);
    expect(file(result, '/client/corebancario/CoreBancarioClient.java')).not.toContain('Stream(');
  });
});

describe('pacotes dos DTOs da principal (D48)', () => {
  const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
  const ok = (schema: string) => ({
    '200': { description: 'ok', content: { 'application/json': { schema: ref(schema) } } },
    '400': { description: 'erro', content: { 'application/json': { schema: ref('Erro') } } },
  });
  const object = (properties: Record<string, unknown>) => ({ type: 'object', properties });
  const spec = {
    openapi: '3.0.3',
    info: { title: 'Recursos', version: '1.0.0' },
    paths: {
      '/a': { get: { operationId: 'listarA', responses: ok('RespostaA') } },
      '/x/{id}/a': { get: { operationId: 'outroA', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: ok('Solo') } },
      '/b/{id}/c': { get: { operationId: 'lerC', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: ok('RespostaC') } },
      '/d': { get: { operationId: 'lerD', responses: ok('Quatro') } },
      '/e': { get: { operationId: 'lerE', responses: ok('Quatro') } },
      '/error': { get: { operationId: 'lerErro', responses: ok('Solo2') } },
    },
    components: {
      schemas: {
        RespostaA: object({ solo: ref('Solo'), par: ref('Par'), quatro: ref('Quatro') }),
        RespostaC: object({ par: ref('Par'), quatro: ref('Quatro') }),
        Solo: object({ n: { type: 'string' } }),
        Solo2: object({ n: { type: 'string' } }),
        Par: object({ n: { type: 'string' } }),
        Quatro: object({ n: { type: 'string' } }),
        Erro: object({ mensagem: { type: 'string' } }),
      },
    },
  };

  function packages(layout: 'layer' | 'feature'): Record<string, string> {
    const text = JSON.stringify(spec);
    const project: ProjectFile = { format: PROJECT_FORMAT, formatVersion: PROJECT_FORMAT_VERSION, apis: [{ id: 'recursos', fileName: 'recursos.json', text }], principalId: 'recursos', flows: {} };
    const { plan } = buildPlan(project, () => loadApi(text).model);
    if (!plan) throw new Error('sem plano');
    const result = generateProject(plan, javaQuarkusFactory, { ...javaQuarkusFactory.defaultOptions(plan), layout, includeInitialFiles: false });
    const found: Record<string, string> = {};
    for (const f of result.files) {
      const match = /src\/generated\/java\/com\/example\/recursos\/(.+)\/(\w+)DTO\.java$/.exec(f.path);
      if (match) found[match[2]!] = match[1]!.replace(/\//g, '.');
    }
    return found;
  }

  it('separa por recurso, com common para os compartilhados e error para os só de erro', () => {
    expect(packages('layer')).toEqual({
      // /a e /x/{id}/a são o mesmo recurso: o último segmento fixo do path.
      RespostaA: 'dto.server.a',
      Solo: 'dto.server.a',
      RespostaC: 'dto.server.c',
      // Dois recursos (até três): pasta com os nomes deles dentro de common.
      Par: 'dto.server.common.a_c',
      // Mais de três recursos: direto em common.
      Quatro: 'dto.server.common',
      Erro: 'dto.server.error',
      // Um recurso chamado error não toma o nome da pasta dos erros.
      Solo2: 'dto.server.error2',
    });
  });

  it('aplica a mesma regra dentro do dto de cada funcionalidade', () => {
    const found = packages('feature');
    // Sem tags, a funcionalidade é o primeiro segmento do path (D22): /b/{id}/c fica em b.
    expect(found.RespostaC).toBe('b.dto.c');
    // /a e /x/{id}/a são funcionalidades diferentes, mas o mesmo recurso.
    expect(found.Solo).toBe('shared.dto.a');
    expect(found.Quatro).toBe('shared.dto.common');
    expect(found.Erro).toBe('shared.dto.error');
  });
});
