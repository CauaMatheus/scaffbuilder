// Gera os cenários de referência (D40) e roda o build do Maven em cada projeto gerado
// (`mvn package`, que inclui o build do Quarkus: pega erros de compilação, CDI e config).
// Uso: pnpm check:java   (precisa de Java 25 e Maven; o cenário accounts precisa de `pnpm fixtures`)

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { buildPlan, generateProject } from '../packages/core/src/index.ts';
import { javaQuarkusFactory } from '../packages/java-quarkus/src/index.ts';
import { accountsScenario, casosScenario, hasAccountsSpec, resumoScenario, type Scenario } from '../fixtures/scenarios/index.ts';

const root = mkdtempSync(join(tmpdir(), 'scaffbuilder-java-'));
const scenarios: Array<[string, Scenario, Record<string, unknown>]> = [
  ['resumo', resumoScenario(), {}],
  ['resumo-feature', resumoScenario(), { layout: 'feature' }],
  ['casos', casosScenario(), {}],
  ...(hasAccountsSpec() ? [['accounts', accountsScenario(), {}] as [string, Scenario, Record<string, unknown>]] : []),
];
if (!hasAccountsSpec()) console.log('aviso: sem as specs do Open Finance (pnpm fixtures); o cenário accounts fica de fora');

let failed = 0;
for (const [name, scenario, overrides] of scenarios) {
  const { plan, diagnostics } = buildPlan(scenario.project, scenario.modelOf);
  if (!plan) {
    console.error(`${name}: sem plano`, diagnostics);
    failed++;
    continue;
  }
  const result = generateProject(plan, javaQuarkusFactory, { ...javaQuarkusFactory.defaultOptions(plan), ...overrides });
  if (result.blocked) {
    console.error(`${name}: geração bloqueada`, result.diagnostics.filter((d) => d.severity === 'error'));
    failed++;
    continue;
  }
  const dir = join(root, name);
  for (const file of result.files) {
    mkdirSync(dirname(join(dir, file.path)), { recursive: true });
    writeFileSync(join(dir, file.path), file.content);
  }
  const started = Date.now();
  const build = spawnSync('mvn', ['-B', '-q', 'package', '-DskipTests'], { cwd: dir, encoding: 'utf8' });
  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  if (build.status === 0) {
    console.log(`${name}: ok (${result.files.length} arquivos, ${seconds}s)`);
  } else {
    failed++;
    console.error(`${name}: FALHOU em ${dir}`);
    console.error(`${build.stdout}\n${build.stderr}`.split('\n').filter((l) => /ERROR|error:/.test(l)).slice(0, 30).join('\n'));
  }
}
console.log(`projetos em ${root}`);
process.exit(failed > 0 ? 1 : 0);
