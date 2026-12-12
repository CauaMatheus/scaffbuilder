// Resume o plano de geração dos cenários de referência (D40).
// Uso: node scripts/print-plan.ts

import { buildPlan } from '../packages/core/src/index.ts';
import { accountsScenario, hasAccountsSpec, resumoScenario } from '../fixtures/scenarios/index.ts';

for (const scenario of [resumoScenario(), ...(hasAccountsSpec() ? [accountsScenario()] : [])]) {
  const { plan, diagnostics } = buildPlan(scenario.project, scenario.modelOf);
  console.log(`### ${scenario.name}`);
  for (const d of diagnostics) console.log(`${d.severity} ${d.code} ${d.flow ?? d.api ?? ''} ${d.message}`);
  if (!plan) continue;
  console.log('grupos', JSON.stringify(plan.principal.groups), '| erro', plan.principal.errorType);
  for (const c of plan.clients) console.log('client', c.apiId, c.operations.join(','), JSON.stringify(c.types), c.settings.auth.kind);
  for (const e of plan.endpoints) console.log('endpoint', e.operationId, e.implemented ? 'com fluxo' : '501', JSON.stringify(e.stages), JSON.stringify(e.loops));
}
