// Gera o projeto Java de um cenário de referência (D40) numa pasta, para compilar com o Maven.
// Uso: node scripts/generate-scenario.ts <resumo|accounts|casos> <pasta> [--auth=<tipo>] [--layout=feature]
// --auth troca a autenticação do Core Bancário, para compilar cada tipo do D14.

import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildPlan, generateProject, type ApiAuth } from '../packages/core/src/index.ts';
import { javaQuarkusFactory } from '../packages/java-quarkus/src/index.ts';
import { accountsScenario, casosScenario, resumoScenario } from '../fixtures/scenarios/index.ts';

const [name, target, ...flags] = process.argv.slice(2);
const flag = (key: string) => flags.find((f) => f.startsWith(`--${key}=`))?.slice(key.length + 3);
const AUTH: Record<string, ApiAuth> = {
  none: { kind: 'none' },
  apiKey: { kind: 'apiKey', in: 'header', name: 'X-Api-Key' },
  apiKeyQuery: { kind: 'apiKey', in: 'query', name: 'api_key' },
  basic: { kind: 'basic' },
  bearer: { kind: 'bearer' },
  clientCredentials: { kind: 'clientCredentials', tokenUrl: 'https://auth.banco.test/oauth/token', scopes: ['contas'] },
  propagate: { kind: 'propagate' },
  custom: { kind: 'custom' },
};
if (!name || !target) {
  console.error('Uso: node scripts/generate-scenario.ts <resumo|accounts|casos> <pasta>');
  process.exit(2);
}
const scenario = name === 'accounts' ? accountsScenario() : name === 'casos' ? casosScenario() : resumoScenario();
const auth = flag('auth');
if (auth) {
  const core = scenario.project.apis.find((a) => a.id === 'core-bancario')!;
  core.settings = { ...core.settings, auth: AUTH[auth]!, mtls: auth === 'clientCredentials' };
}
const { plan, diagnostics } = buildPlan(scenario.project, scenario.modelOf);
if (!plan) {
  console.error(diagnostics);
  process.exit(1);
}
const options = { ...javaQuarkusFactory.defaultOptions(plan), ...(flag('layout') === 'feature' ? { layout: 'feature' as const } : {}) };
const result = generateProject(plan, javaQuarkusFactory, options);
for (const d of result.diagnostics) console.log(`${d.severity.padEnd(7)} ${d.code} ${d.flow ?? d.api ?? ''} ${d.message}`);
if (result.blocked) process.exit(1);
// Só apaga uma pasta criada por este script (com o marcador), nunca uma pasta qualquer.
const MARKER = '.scaffbuilder-scenario';
if (existsSync(target) && readdirSync(target).length > 0 && !existsSync(join(target, MARKER))) {
  console.error(`${target} já existe e não foi criada por este script; escolha outra pasta.`);
  process.exit(1);
}
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
writeFileSync(join(target, MARKER), 'Pasta gerada por scripts/generate-scenario.ts; pode ser apagada.\n');
for (const file of result.files) {
  const path = join(target, file.path);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, file.content);
}
console.log(`${result.files.length} arquivos em ${target}`);
