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
  if (!plan) throw new Error('no plan');
  return generateProject(plan, javaQuarkusFactory, { ...javaQuarkusFactory.defaultOptions(plan), ...options });
}

function file(result: GenerationResult, suffix: string): string {
  const found = result.files.find((f) => f.path.endsWith(suffix));
  if (!found) throw new Error(`no ${suffix}: ${result.files.map((f) => f.path).join(', ')}`);
  return found.content;
}

async function snapshot(name: string, result: GenerationResult) {
  for (const f of result.files) await expect(f.content).toMatchFileSnapshot(join(snapshots, name, f.path));
  await expect(`${result.files.map((f) => f.path).join('\n')}\n`).toMatchFileSnapshot(join(snapshots, `${name}.files.txt`));
  const notes = result.diagnostics.map((d) => `${d.severity} ${d.code}${d.flow ? ` [${d.flow}]` : ''}${d.api ? ` [${d.api}]` : ''} ${d.message}`);
  await expect(`${notes.join('\n')}\n`).toMatchFileSnapshot(join(snapshots, `${name}.diagnostics.txt`));
}

describe('reference scenarios (D40)', () => {
  it('generates Resumo financeiro on top of Core Bancário', async () => {
    const result = generate(resumoScenario());
    expect(result.blocked).toBe(false);
    await snapshot('resumo', result);
  });

  it('organizes by feature when asked (D21)', async () => {
    const result = generate(resumoScenario(), { layout: 'feature' });
    await expect(`${result.files.map((f) => f.path).join('\n')}\n`).toMatchFileSnapshot(join(snapshots, 'resumo-feature.files.txt'));
  });

  it.runIf(hasAccountsSpec())('generates Accounts 2.5.1 on top of Core Bancário', async () => {
    const result = generate(accountsScenario());
    expect(result.blocked).toBe(false);
    await snapshot('accounts', result);
  });

  it('is deterministic (D3)', () => {
    const first = generate(resumoScenario());
    const second = generate(resumoScenario());
    expect(second.files).toEqual(first.files);
    expect(createZip(second.files)).toEqual(createZip(first.files));
  });
});

describe('options and initial files (D4)', () => {
  it('blocks invalid options', () => {
    const result = generate(resumoScenario(), { basePackage: 'Com.Exemplo', groupId: 'class.x', artifactId: 'Meu App' });
    expect(result.blocked).toBe(true);
    expect(result.diagnostics.filter((d) => d.code === 'java-option-invalid')).toHaveLength(3);
  });

  it('without initial files, only writes to src/generated', () => {
    const result = generate(resumoScenario(), { includeInitialFiles: false });
    expect(result.files.every((f) => f.path.startsWith('src/generated/'))).toBe(true);
    expect(result.files.some((f) => f.path === 'src/generated/scaffbuilder.json')).toBe(true);
  });

  it('never writes secrets: the config asks for environment variables (D14)', () => {
    const scenario = resumoScenario();
    scenario.project.apis[1]!.settings = { auth: { kind: 'basic' } };
    const config = file(generate(scenario), 'microprofile-config.properties');
    expect(config).toContain('scaffbuilder.clients.core-bancario.username=${CORE_BANCARIO_USERNAME}');
    expect(config).toContain('scaffbuilder.clients.core-bancario.password=${CORE_BANCARIO_PASSWORD}');
  });
});

describe('hard types and names (D18, D22, D24, D36)', () => {
  it('generates enums, unions, inheritance and validation as decided', async () => {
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
  if (!plan) throw new Error('no plan');
  return generateProject(plan, javaQuarkusFactory, { ...javaQuarkusFactory.defaultOptions(plan), includeInitialFiles: false });
}

describe('resource parameters (D49)', () => {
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

  it('gathers path, query and header in a record read with @BeanParam', () => {
    const result = generateSpec(spec);
    const params = file(result, '/api/params/LerItemParams.java');
    expect(params).toContain('public record LerItemParams(');
    expect(params).toContain('@PathParam("id")');
    expect(file(result, '/api/ItensResource.java')).toContain('public RestResponse<ItemDTO> lerItem(@Valid @BeanParam LerItemParams params, @Context UriInfo uriInfo) {');
  });

  it('passes the record to the service, the hooks and the mapper that uses a parameter', () => {
    const scenario = resumoScenario();
    const flows = scenario.project.flows;
    flows.listarLancamentosDaConta = connect(flows.listarLancamentosDaConta!, { node: 'input', field: 'req:path.contaId' }, { node: 'output', field: 'res:body.itens[].descricao' });
    const result = generate(scenario);
    expect(result.blocked).toBe(false);
    const service = file(result, '/service/ResumoService.java');
    expect(service).toContain('public RestResponse<StreamingOutput> listarLancamentosDaConta(RequestContext context, ListarLancamentosDaContaParams params) {');
    // With streaming (D30), the parameter is used by each item's mapper.
    expect(service).toContain('mapper.listarLancamentosDaContaItem(item, params)');
    const mapper = file(result, '/mapper/ResumoMapper.java');
    expect(mapper).toContain('ListarLancamentosDaContaParams params');
    expect(mapper).toContain('params.contaId()');
    expect(file(result, '/service/hook/ResumoHooks.java')).toContain('ResumirContasParams params,');
    expect(file(result, '/api/ResumoResource.java')).toContain('return service.listarLancamentosDaConta(context, params);');
  });

  it('does not give a record component the name of an Object method', () => {
    const result = generateSpec(spec);
    expect(file(result, '/api/params/LerItemParams.java')).toContain('String hashCode2');
    expect(file(result, '/service/hook/ItensHooks.java')).toContain('LerItemParams params');
    const item = file(result, '/ItemDTO.java');
    expect(item).toContain('@JsonProperty("toString")');
    expect(item).toContain('String toString2');
  });
});

/** Resumo with a chain of transforms over a secondary API's data, inside the streaming. */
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

describe('transforms (D10, D42)', () => {
  it("sends the failure to read a secondary API's data to that API's error table", () => {
    const result = generate(chainedTransforms());
    expect(result.blocked).toBe(false);
    expect(file(result, '/mapper/ResumoMapper.java')).toContain(
      'Transforms.formatNumber(Transforms.convert(Nulls.get(item, v -> v.descricao()), t -> new BigDecimal(t.trim()), CoreBancarioErrors::failure), 0, RoundingMode.HALF_UP)',
    );
  });

  it('converts on the link when the types differ, with the failure going to whoever sent the data (D45)', () => {
    const mapper = file(generate(casosScenario()), '/mapper/CasosMapper.java');
    expect(mapper).toContain('Transforms.convert(Nulls.get(body, v -> v.texto()), t -> Integer.valueOf(t.trim()), ApiException::invalidInput)');
  });

  it('blocks free code written in another language (D10)', () => {
    const scenario = casosScenario();
    const flow = scenario.project.flows.criarCaso!;
    const code = flow.transforms.find((t) => t.fn === 'code')!.id;
    scenario.project.flows.criarCaso = updateTransform(flow, code, { language: 'kotlin' });
    const result = generate(scenario);
    expect(result.blocked).toBe(true);
    expect(result.diagnostics.map((d) => d.code)).toContain('java-transform-language');
  });
});

describe('generated code quality', () => {
  it('leaves no unused imports', () => {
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

  it('generates a plain enum when the values are already constant names (D18)', () => {
    const resumo = generate(resumoScenario());
    const plain = file(resumo, '/LancamentoNatureza.java');
    expect(plain).toContain('public enum LancamentoNatureza {\n    CREDITO,\n    DEBITO\n}');
    expect(plain).not.toContain('fromValue');
    expect(plain).not.toContain('enumeration');
    // Enum to enum between two plain enums goes through the constant name.
    expect(file(resumo, '/ResumoMapper.java')).toContain('LancamentoNatureza.valueOf(v.name())');
    // Without this, Jackson would accept a plain enum constant's index (0, "1") as a value (D42).
    expect(file(resumo, '/JacksonCustomizer.java')).toContain('mapper.enable(DeserializationFeature.FAIL_ON_NUMBERS_FOR_ENUMS);');

    const withValues = file(generate(casosScenario()), '/ResponseEnum.java');
    expect(withValues).toContain('SIM("sim")');
    expect(withValues).toContain('public static ResponseEnum fromValue(String value)');
  });

  it('writes schema examples in `examples`, since `example` is deprecated (MicroProfile OpenAPI 4)', () => {
    const scenarios = [resumoScenario(), casosScenario(), ...(hasAccountsSpec() ? [accountsScenario()] : [])];
    const deprecated = scenarios.flatMap((s) =>
      generate(s)
        .files.filter((f) => f.path.endsWith('.java'))
        .flatMap((f) => [...f.content.matchAll(/@Schema\((?:[^()]|\([^()]*\))*\)/g)].filter((m) => /\bexample = /.test(m[0])).map(() => f.path)),
    );
    expect(deprecated).toEqual([]);
  });
});

describe('streaming (D30)', () => {
  it('reads and writes the list item by item when the core allows it', () => {
    const result = generate(resumoScenario());
    const service = file(result, '/service/ResumoService.java');
    expect(service).toContain('public RestResponse<StreamingOutput> listarLancamentosDaConta(');
    expect(service).toContain('coreBancario.listarLancamentosStream(');
    expect(service).toContain('jsonStreams.reader(call1Stream, CoreBancarioErrors::failure, "lancamentos")');
    expect(service).toContain('jsonStreams.writer(output, "itens")');
    expect(file(result, '/client/corebancario/CoreBancarioClient.java')).toContain('InputStream listarLancamentosStream(');
    expect(file(result, '/service/hook/ResumoHooks.java')).toContain('LancamentoDTO listarLancamentosDaContaItem(');
    expect(file(result, '/api/ResumoResource.java')).toContain('public RestResponse<StreamingOutput> listarLancamentosDaConta(');
    expect(result.files.some((f) => f.path.endsWith('/shared/json/JsonStreams.java'))).toBe(true);
  });

  it('builds the list in memory when the user turns streaming off', () => {
    const scenario = resumoScenario();
    const flows = scenario.project.flows;
    flows.listarLancamentosDaConta = toggleStreaming(flows.listarLancamentosDaConta!, { node: 'output', field: 'res:body.itens' });
    const result = generate(scenario);
    expect(file(result, '/service/ResumoService.java')).toContain('public RestResponse<LancamentosDTO> listarLancamentosDaConta(');
    expect(result.files.some((f) => f.path.endsWith('/shared/json/JsonStreams.java'))).toBe(false);
    expect(file(result, '/client/corebancario/CoreBancarioClient.java')).not.toContain('Stream(');
  });
});

describe("packages of the main API's DTOs (D48)", () => {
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
    if (!plan) throw new Error('no plan');
    const result = generateProject(plan, javaQuarkusFactory, { ...javaQuarkusFactory.defaultOptions(plan), layout, includeInitialFiles: false });
    const found: Record<string, string> = {};
    for (const f of result.files) {
      const match = /src\/generated\/java\/com\/example\/recursos\/(.+)\/(\w+)DTO\.java$/.exec(f.path);
      if (match) found[match[2]!] = match[1]!.replace(/\//g, '.');
    }
    return found;
  }

  it('splits by resource, with common for the shared ones and error for the error-only ones', () => {
    expect(packages('layer')).toEqual({
      // /a and /x/{id}/a are the same resource: the last fixed segment of the path.
      RespostaA: 'dto.server.a',
      Solo: 'dto.server.a',
      RespostaC: 'dto.server.c',
      // Two resources (up to three): a folder with their names inside common.
      Par: 'dto.server.common.a_c',
      // More than three resources: directly in common.
      Quatro: 'dto.server.common',
      Erro: 'dto.server.error',
      // A resource named error does not take the name of the errors folder.
      Solo2: 'dto.server.error2',
    });
  });

  it('applies the same rule inside each feature dto', () => {
    const found = packages('feature');
    // Without tags, the feature is the first segment of the path (D22): /b/{id}/c goes in b.
    expect(found.RespostaC).toBe('b.dto.c');
    // /a and /x/{id}/a are different features, but the same resource.
    expect(found.Solo).toBe('shared.dto.a');
    expect(found.Quatro).toBe('shared.dto.common');
    expect(found.Erro).toBe('shared.dto.error');
  });
});

describe('enums, secondary API DTOs and hooks in their own subpackages (D53)', () => {
  const paths = (options: Partial<JavaOptions> = {}) =>
    generate(resumoScenario(), options).files.map((f) => f.path.replace('src/generated/java/com/example/resumofinanceiro/', ''));

  it('puts enums in `enums` and splits the secondary API DTOs by resource, like the main API', () => {
    const files = paths();
    expect(files).toContain('dto/server/contas/enums/TipoConta.java');
    expect(files).toContain('dto/server/contas/ResumoContasDTO.java');
    expect(files).toContain('dto/clients/corebancario/contas/enums/CoreBancarioTipoConta.java');
    expect(files).toContain('dto/clients/corebancario/lancamentos/ListaLancamentosDTO.java');
    // Used by three resources of the Core Bancário spec: a folder with their names inside common.
    expect(files).toContain('dto/clients/corebancario/common/lancamentos_limites_saldos/ValorDTO.java');
  });

  it('puts the hooks in a `hook` subpackage, in both layouts', () => {
    expect(paths()).toEqual(expect.arrayContaining(['service/hook/ResumoHooks.java', 'service/hook/DefaultResumoHooks.java', 'service/ResumoService.java']));
    expect(paths({ layout: 'feature' })).toEqual(
      expect.arrayContaining(['resumo/hook/ResumoHooks.java', 'resumo/hook/DefaultResumoHooks.java', 'resumo/ResumoService.java', 'client/corebancario/dto/contas/ContaDTO.java']),
    );
  });
});
