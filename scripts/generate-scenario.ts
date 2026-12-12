// Gera o projeto Java de um cenário de referência (D40) numa pasta, para compilar com o Maven.
// Uso: node scripts/generate-scenario.ts <resumo|accounts> <pasta>

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildPlan, generateProject } from '../packages/core/src/index.ts';
import { javaQuarkusFactory } from '../packages/java-quarkus/src/index.ts';
import { accountsScenario, resumoScenario } from '../fixtures/scenarios/index.ts';

const [name, target] = process.argv.slice(2);
if (!name || !target) {
  console.error('Uso: node scripts/generate-scenario.ts <resumo|accounts> <pasta>');
  process.exit(2);
}
const scenario = name === 'accounts' ? accountsScenario() : resumoScenario();
const { plan, diagnostics } = buildPlan(scenario.project, scenario.modelOf);
if (!plan) {
  console.error(diagnostics);
  process.exit(1);
}
const result = generateProject(plan, javaQuarkusFactory, javaQuarkusFactory.defaultOptions(plan));
for (const d of result.diagnostics) console.log(`${d.severity.padEnd(7)} ${d.code} ${d.flow ?? d.api ?? ''} ${d.message}`);
if (result.blocked) process.exit(1);
rmSync(target, { recursive: true, force: true });
for (const file of result.files) {
  const path = join(target, file.path);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, file.content);
}
console.log(`${result.files.length} arquivos em ${target}`);
