import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { accountsScenario, casosScenario, hasAccountsSpec, resumoScenario, type Scenario } from '../../../fixtures/scenarios/index.ts';
import { buildPlan, createZip, generateProject, type GenerationResult } from '../../core/src/index.ts';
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
