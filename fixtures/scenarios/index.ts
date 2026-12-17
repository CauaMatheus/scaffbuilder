// Cenários de referência (docs/decisions.md, D40), montados com as mesmas operações que a tela usa.
// Servem aos testes do plano de geração, aos snapshots do código gerado e à checagem de compilação.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addCall,
  addLoop,
  addTransform,
  connect,
  emptyFlow,
  loadApi,
  PROJECT_FORMAT,
  PROJECT_FORMAT_VERSION,
  setGuard,
  setLoopTarget,
  setTransformInputs,
  updateTransform,
  type ApiModel,
  type Flow,
  type ProjectApi,
  type ProjectFile,
  type Transform,
  type TransformFunction,
} from '../../packages/core/src/index.ts';

export const OPENAPI_DIR = join(dirname(fileURLToPath(import.meta.url)), '../openapi');

export interface Scenario {
  name: string;
  project: ProjectFile;
  modelOf: (api: ProjectApi) => ApiModel | undefined;
}

function api(id: string, path: string): ProjectApi {
  return { id, fileName: path.split('/').pop()!, text: readFileSync(join(OPENAPI_DIR, path), 'utf8') };
}

function scenario(name: string, apis: ProjectApi[], principalId: string, flows: Record<string, Flow>): Scenario {
  const cache = new Map<string, ApiModel | undefined>();
  return {
    name,
    project: { format: PROJECT_FORMAT, formatVersion: PROJECT_FORMAT_VERSION, apis, principalId, flows },
    modelOf: (a) => {
      if (!cache.has(a.text)) cache.set(a.text, loadApi(a.text).model);
      return cache.get(a.text);
    },
  };
}

const at = { x: 0, y: 0 };

class FlowBuilder {
  flow: Flow = emptyFlow();

  call(apiId: string, operationId: string, loop?: string): string {
    const result = addCall(this.flow, apiId, operationId, at, loop);
    this.flow = result.flow;
    return result.id;
  }

  loop(node: string, field: string, target?: string): string {
    const result = addLoop(this.flow, { node, field }, at, { width: 640, height: 440 });
    this.flow = result.flow;
    if (target) this.flow = setLoopTarget(this.flow, result.id, { node: 'output', field: target });
    return result.id;
  }

  /** Acrescenta uma transformação (D10) com as opções dadas; devolve o id. */
  transform(fn: TransformFunction, options: Partial<Omit<Transform, 'id' | 'fn' | 'inputs'>> = {}, inputs?: string[]): string {
    // Numa coluna entre a entrada e a saída, para o canvas ficar legível.
    const result = addTransform(this.flow, fn, { x: 520, y: 40 + this.flow.transforms.length * 260 });
    this.flow = updateTransform(result.flow, result.id, options);
    if (inputs) this.flow = setTransformInputs(this.flow, result.id, inputs);
    return result.id;
  }

  link(source: string, target: string): this {
    const [sourceNode, sourceField] = split(source);
    const [targetNode, targetField] = split(target);
    this.flow = connect(this.flow, { node: sourceNode, field: sourceField }, { node: targetNode, field: targetField });
    return this;
  }
}

/** `call-1 res:body.x` → [`call-1`, `res:body.x`]. */
function split(ref: string): [string, string] {
  const index = ref.indexOf(' ');
  return [ref.slice(0, index), ref.slice(index + 1)];
}

/**
 * Resumo financeiro (principal fictícia) sobre o Core Bancário (secundária fictícia):
 * lista as contas do consentimento e, para cada uma, consulta o saldo e, só nas contas
 * correntes, o limite. Também tem um endpoint que repassa uma lista grande (streaming) e um
 * endpoint sem fluxo (501).
 */
export function resumoScenario(): Scenario {
  const resumo = new FlowBuilder();
  const listar = resumo.call('core-bancario', 'listarContas');
  const contas = resumo.loop(listar, 'res:body.contas', 'res:body.contas');
  const saldos = resumo.call('core-bancario', 'consultarSaldos', contas);
  const limites = resumo.call('core-bancario', 'consultarLimites', contas);
  resumo.flow = setGuard(resumo.flow, limites, { field: { node: listar, field: 'res:body.contas[].tipo' }, operator: 'equals', value: 'CORRENTE' });
  resumo
    .link('input req:query.consentimentoId', `${listar} req:path.consentimentoId`)
    .link(`${listar} res:body.contas[].id`, `${saldos} req:path.contaId`)
    .link(`${listar} res:body.contas[].id`, `${limites} req:path.contaId`)
    .link(`${listar} res:body.contas[].id`, 'output res:body.contas[].contaId')
    .link(`${saldos} res:body.disponivel.valor`, 'output res:body.contas[].saldoDisponivel')
    .link(`${saldos} res:body.disponivel.moeda`, 'output res:body.contas[].moeda')
    .link(`${saldos} res:body.atualizadoEm`, 'output res:body.contas[].atualizadoEm')
    .link(`${limites} res:body.chequeEspecial.valor`, 'output res:body.contas[].limiteDisponivel')
    .link('context ctx:now', 'output res:body.geradoEm')
    .link('context ctx:request.uri', 'output res:body.origem')
    .link('input req:header.x-correlation-id', 'output res:header.x-correlation-id');
  // Os tipos de conta das duas APIs têm nomes diferentes: tabela de valores (D42).
  const tipo = resumo.transform('enumTable', { table: { CORRENTE: 'CONTA_CORRENTE', POUPANCA: 'CONTA_POUPANCA', PAGAMENTO: 'CONTA_PAGAMENTO' } });
  resumo.link(`${listar} res:body.contas[].tipo`, `${tipo} in:valor`).link(`${tipo} out:valor`, 'output res:body.contas[].tipo');

  const lancamentos = new FlowBuilder();
  const listarLancamentos = lancamentos.call('core-bancario', 'listarLancamentos');
  lancamentos
    .link('input req:path.contaId', `${listarLancamentos} req:path.contaId`)
    .link(`${listarLancamentos} res:body.lancamentos[].id`, 'output res:body.itens[].id')
    .link(`${listarLancamentos} res:body.lancamentos[].valor.valor`, 'output res:body.itens[].valor')
    .link(`${listarLancamentos} res:body.lancamentos[].natureza`, 'output res:body.itens[].natureza')
    .link(`${listarLancamentos} res:body.lancamentos[].descricao`, 'output res:body.itens[].descricao')
    .link(`${listarLancamentos} res:body.lancamentos[].dataHora`, 'output res:body.itens[].dataHora');

  return scenario(
    'resumo-financeiro',
    [api('resumo-financeiro', 'synthetic/resumo-financeiro.yaml'), api('core-bancario', 'synthetic/core-bancario.yaml')],
    'resumo-financeiro',
    { resumirContas: resumo.flow, listarLancamentosDaConta: lancamentos.flow },
  );
}

export const ACCOUNTS_SPEC = 'open-finance-brasil/accounts/2.5.1.yaml';

export function hasAccountsSpec(): boolean {
  return existsSync(join(OPENAPI_DIR, ACCOUNTS_SPEC));
}

/**
 * Cenário A do D40: Accounts 2.5.1 do Open Finance como principal, sobre o Core Bancário.
 * A spec do Open Finance vem de `pnpm fixtures`.
 */
export function accountsScenario(): Scenario {
  const list = new FlowBuilder();
  const contas = list.call('core-bancario', 'listarContas');
  list
    .link('context ctx:token.scope.consentId', `${contas} req:path.consentimentoId`)
    .link(`${contas} res:body.contas[].id`, 'output res:body.data[].accountId')
    .link(`${contas} res:body.contas[].instituicao.nome`, 'output res:body.data[].brandName')
    .link(`${contas} res:body.contas[].instituicao.cnpj`, 'output res:body.data[].companyCnpj')
    .link(`${contas} res:body.contas[].instituicao.compe`, 'output res:body.data[].compeCode')
    .link(`${contas} res:body.contas[].agencia`, 'output res:body.data[].branchCode')
    .link(`${contas} res:body.contas[].numero`, 'output res:body.data[].number')
    .link(`${contas} res:body.contas[].digito`, 'output res:body.data[].checkDigit')
    .link(`${contas} res:body.total`, 'output res:body.meta.totalRecords')
    .link('context ctx:request.uri', 'output res:body.links.self')
    .link('context ctx:now', 'output res:body.meta.requestDateTime')
    .link('input req:header.x-fapi-interaction-id', 'output res:header.x-fapi-interaction-id');
  const tipoConta = list.transform('enumTable', {
    table: { CORRENTE: 'CONTA_DEPOSITO_A_VISTA', POUPANCA: 'CONTA_POUPANCA', PAGAMENTO: 'CONTA_PAGAMENTO_PRE_PAGA' },
  });
  const paginas = list.transform('constant', { value: '1' });
  const versao = list.transform('constant', { value: '2.5.1' });
  list
    .link(`${contas} res:body.contas[].tipo`, `${tipoConta} in:valor`)
    .link(`${tipoConta} out:valor`, 'output res:body.data[].type')
    .link(`${paginas} out:valor`, 'output res:body.meta.totalPages')
    .link(`${versao} out:valor`, 'output res:header.x-v');

  const balances = new FlowBuilder();
  const saldos = balances.call('core-bancario', 'consultarSaldos');
  balances.link('input req:path.accountId', `${saldos} req:path.contaId`);
  for (const [from, to] of [
    ['disponivel', 'availableAmount'],
    ['bloqueado', 'blockedAmount'],
    ['investido', 'automaticallyInvestedAmount'],
  ] as const) {
    balances.link(`${saldos} res:body.${from}.valor`, `output res:body.data.${to}.amount`);
    balances.link(`${saldos} res:body.${from}.moeda`, `output res:body.data.${to}.currency`);
  }
  balances
    .link(`${saldos} res:body.atualizadoEm`, 'output res:body.data.updateDateTime')
    .link('context ctx:request.uri', 'output res:body.links.self')
    .link('context ctx:now', 'output res:body.meta.requestDateTime')
    .link('input req:header.x-fapi-interaction-id', 'output res:header.x-fapi-interaction-id');
  const versaoSaldos = balances.transform('constant', { value: '2.5.1' });
  const umRegistro = balances.transform('constant', { value: '1' });
  balances
    .link(`${versaoSaldos} out:valor`, 'output res:header.x-v')
    .link(`${umRegistro} out:valor`, 'output res:body.meta.totalRecords')
    .link(`${umRegistro} out:valor`, 'output res:body.meta.totalPages');

  return scenario(
    'accounts',
    [api('accounts', ACCOUNTS_SPEC), api('core-bancario', 'synthetic/core-bancario.yaml')],
    'accounts',
    { accountsGetAccounts: list.flow, accountsGetAccountsAccountIdBalances: balances.flow },
  );
}

/** Tipos e nomes difíceis para a geração Java (D18, D22, D24, D36): só a principal, ecoando o corpo. */
export function casosScenario(): Scenario {
  const flow = new FlowBuilder();
  for (const field of ['class', 'default', 'resposta', 'filho', 'pets', 'quando', 'dia', 'etiquetas']) {
    flow.link(`input req:body.${field}`, `output res:body.${field}`);
  }
  // Uma transformação de cada função do catálogo (D10) e a tabela de valores (D42).
  const out = (field: string) => `output res:body.transformacoes.${field}`;
  const convertido = flow.transform('convert');
  const numero = flow.transform('formatNumber', { decimals: 2, rounding: 'HALF_EVEN' });
  const data = flow.transform('formatDate', { pattern: 'dd/MM/yyyy HH:mm' });
  const juntos = flow.transform('concat', { separator: '-' });
  const versao = flow.transform('constant', { value: 'v1' });
  const comPadrao = flow.transform('default', { value: 'vazio' });
  const primeiro = flow.transform('coalesce');
  const situacao = flow.transform('enumTable', { table: { sim: 'SIM', não: 'NAO', '1 dia': 'UM_DIA' } });
  const dobro = flow.transform('code', { code: 'return valor == null ? null : valor * 2;' }, ['valor']);
  flow
    .link('input req:body.texto', `${convertido} in:valor`)
    .link(`${convertido} out:valor`, out('convertido'))
    .link('input req:body.x-valor', `${numero} in:valor`)
    .link(`${numero} out:valor`, out('numero'))
    .link('input req:body.quando', `${data} in:valor`)
    .link(`${data} out:valor`, out('data'))
    .link('input req:body.class', `${juntos} in:1`)
    .link('input req:body.codigo', `${juntos} in:2`)
    .link(`${juntos} out:valor`, out('juntos'))
    .link(`${versao} out:valor`, out('versao'))
    .link('input req:body.livre', `${comPadrao} in:valor`)
    .link(`${comPadrao} out:valor`, out('comPadrao'))
    .link('input req:body.livre', `${primeiro} in:1`)
    .link('input req:body.class', `${primeiro} in:2`)
    .link(`${primeiro} out:valor`, out('primeiro'))
    .link('input req:body.resposta', `${situacao} in:valor`)
    .link(`${situacao} out:valor`, out('situacao'))
    .link('input req:body.default', `${dobro} in:valor`)
    .link(`${dobro} out:valor`, out('dobro'));
  return scenario('casos', [api('casos', 'synthetic/casos-dificeis.yaml')], 'casos', { criarCaso: flow.flow });
}
