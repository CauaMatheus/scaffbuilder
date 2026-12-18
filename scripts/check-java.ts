// Generates the reference scenarios (D40) and runs the Maven build on each generated project
// (`mvn package`, which includes the Quarkus build: catches compilation, CDI and config errors).
// Fails on any use of something deprecated, reported by javac or by the Quarkus build (D51).
// Then compares the OpenAPI document Quarkus builds from the annotations with the main spec (D47).
// Usage: pnpm check:java   (needs Java 25 and Maven; the accounts scenario needs `pnpm fixtures`)

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { buildPlan, generateProject } from '../packages/core/src/index.ts';
import { javaQuarkusFactory } from '../packages/java-quarkus/src/index.ts';
import { accountsScenario, casosScenario, hasAccountsSpec, resumoScenario, type Scenario } from '../fixtures/scenarios/index.ts';
import { Diagnostics } from '../packages/core/src/diagnostics.ts';
import { readYaml } from '../packages/core/src/yaml.ts';
import { OpenApiDiff } from './openapi-diff.ts';

function parse(text: string): Record<string, unknown> {
  const root = readYaml(text, new Diagnostics());
  if (!root) throw new Error('unreadable OpenAPI document');
  return root;
}

const root = mkdtempSync(join(tmpdir(), 'scaffbuilder-java-'));
const scenarios: Array<[string, Scenario, Record<string, unknown>]> = [
  ['resumo', resumoScenario(), {}],
  ['resumo-feature', resumoScenario(), { layout: 'feature' }],
  ['casos', casosScenario(), {}],
  ...(hasAccountsSpec() ? [['accounts', accountsScenario(), {}] as [string, Scenario, Record<string, unknown>]] : []),
];
if (!hasAccountsSpec()) console.log('warning: no Open Finance specs (pnpm fixtures); the accounts scenario is skipped');

let failed = 0;
for (const [name, scenario, overrides] of scenarios) {
  const { plan, diagnostics } = buildPlan(scenario.project, scenario.modelOf);
  if (!plan) {
    console.error(`${name}: no plan`, diagnostics);
    failed++;
    continue;
  }
  const result = generateProject(plan, javaQuarkusFactory, { ...javaQuarkusFactory.defaultOptions(plan), ...overrides });
  if (result.blocked) {
    console.error(`${name}: generation blocked`, result.diagnostics.filter((d) => d.severity === 'error'));
    failed++;
    continue;
  }
  const dir = join(root, name);
  for (const file of result.files) {
    mkdirSync(dirname(join(dir, file.path)), { recursive: true });
    writeFileSync(join(dir, file.path), file.content);
  }
  const started = Date.now();
  const build = spawnSync(
    'mvn',
    [
      '-B',
      'package',
      '-DskipTests',
      '-Dmaven.compiler.showDeprecation=true',
      '-Dmaven.compiler.showWarnings=true',
      '-Dquarkus.smallrye-openapi.store-schema-directory=target/openapi',
    ],
    { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  if (build.status !== 0) {
    failed++;
    console.error(`${name}: FAILED in ${dir}`);
    console.error(`${build.stdout}\n${build.stderr}`.split('\n').filter((l) => /ERROR|error:/.test(l)).slice(0, 30).join('\n'));
    continue;
  }
  const deprecated = [...new Set(`${build.stdout}\n${build.stderr}`.split('\n').filter((l) => /WARN/.test(l) && /deprecat/i.test(l)))];
  if (deprecated.length > 0) {
    failed++;
    console.error(`${name}: the generated code uses something deprecated (${deprecated.length}):`);
    console.error(deprecated.slice(0, 30).map((l) => `  ${l.slice(0, 300)}`).join('\n'));
    continue;
  }
  const spec = scenario.project.apis.find((a) => a.id === scenario.project.principalId)!.text;
  const generated = readFileSync(join(dir, 'target/openapi/openapi.yaml'), 'utf8');
  const differences = new OpenApiDiff(parse(spec), parse(generated)).run();
  if (differences.length === 0) {
    console.log(`${name}: ok (${result.files.length} files, ${seconds}s, nothing deprecated, documentation equivalent to the spec)`);
  } else {
    failed++;
    console.error(`${name}: the generated documentation differs from the spec (${differences.length}):`);
    console.error(differences.slice(0, 30).map((d) => `  ${d.slice(0, 400)}`).join('\n'));
  }
}
console.log(`projects in ${root}`);
process.exit(failed > 0 ? 1 : 0);
