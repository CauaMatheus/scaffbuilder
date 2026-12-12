// Plano neutro de geração (D2): tudo o que a geração precisa e não depende da linguagem.
//
// - quais endpoints a principal expõe, agrupados por tag (D22), e quais têm fluxo (D11);
// - a ordem das chamadas de cada endpoint, por etapa, e os "Para cada" (D6, D9);
// - quais secundárias e operações são chamadas, com as configurações efetivas (D43);
// - quais tipos de cada API a geração precisa e, com projeção (D31), quais propriedades;
// - os erros que impedem a geração (D35: ligação quebrada bloqueia).

import { childrenOf, fieldRoots, isAncestorPath, mappableContent, splitFieldId, successResponse } from '../fields.ts';
import { callStages } from '../flow.ts';
import type { ApiModel, NamedType, OperationModel, TypeRef } from '../model.ts';
import { FIXED_NODES, type FieldRef, type Flow, type Guard, type ProjectApi, type ProjectFile } from '../project.ts';
import { defaultCodeName, effectiveSettings, SETTINGS_DEFAULTS, validateSettings, type EffectiveSettings } from '../settings.ts';
import { analyzeFlow, innermostArray, type ArrayPairing } from '../validate.ts';
import type { GenerationDiagnostic } from './factory.ts';

/** Um tipo nomeado que a geração precisa; `all` ou só as propriedades listadas (projeção, D31). */
export interface TypeUse {
  name: string;
  properties: 'all' | string[];
}

/** Grupo de operações da principal: vira um resource e um service (D22). */
export interface GroupPlan {
  /** Tag, ou o primeiro segmento do path para operações sem tag. */
  name: string;
  operations: string[];
}

export interface PrincipalPlan {
  apiId: string;
  model: ApiModel;
  codeName: string;
  groups: GroupPlan[];
  types: TypeUse[];
  /** Tipo do envelope de erro da spec: o mais usado nas respostas de erro (D23). */
  errorType?: string;
}

export interface ClientPlan {
  apiId: string;
  model: ApiModel;
  settings: EffectiveSettings;
  /** Operações chamadas em algum fluxo, na ordem da spec. */
  operations: string[];
  types: TypeUse[];
  /** Operações cujos headers de resposta são usados em ligações. */
  headersUsed: string[];
}

export interface CallPlan {
  id: string;
  apiId: string;
  operationId: string;
  stage: number;
  loop?: string;
  guard?: Guard;
}

/** Unidade de execução de primeiro nível: uma chamada ou um "Para cada" com chamadas dentro. */
export type UnitPlan = { kind: 'call'; id: string } | { kind: 'loop'; id: string };

export interface LoopPlan {
  id: string;
  source: FieldRef;
  target?: FieldRef;
  /** Chamadas de dentro, por etapa. */
  stages: string[][];
  /** Menor limite de concorrência entre as APIs chamadas dentro (D9, D43). */
  concurrency: number;
}

export interface EndpointPlan {
  operationId: string;
  group: string;
  /** `false` quando não há chamadas nem ligações para a saída: o endpoint responde 501 (D11). */
  implemented: boolean;
  flow: Flow;
  /** Chamadas ordenadas por etapa e número. */
  calls: CallPlan[];
  /** Unidades de primeiro nível, por etapa; unidades da mesma etapa rodam em paralelo (D6). */
  stages: UnitPlan[][];
  loops: LoopPlan[];
  pairings: ArrayPairing[];
}

export interface GenerationPlan {
  project: ProjectFile;
  principal: PrincipalPlan;
  clients: ClientPlan[];
  endpoints: EndpointPlan[];
  /** Diagnósticos da validação do projeto e do próprio plano. */
  diagnostics: GenerationDiagnostic[];
}

export interface PlanResult {
  plan?: GenerationPlan;
  diagnostics: GenerationDiagnostic[];
}

function isEmptyFlow(flow: Flow): boolean {
  return flow.calls.length === 0 && flow.loops.length === 0 && flow.mappings.length === 0;
}

function callNumber(id: string): number {
  return Number(id.replace(/^\D+/, '')) || 0;
}

/** Grupo da operação: a primeira tag, ou o primeiro segmento fixo do path (D22). */
export function operationGroup(operation: OperationModel): string {
  const tag = operation.tags[0];
  if (tag) return tag;
  return operation.path.split('/').find((s) => s.length > 0 && !s.startsWith('{')) ?? 'root';
}

/** Tipos usados e, com projeção, as propriedades usadas de cada um. */
class TypeSelection {
  private readonly selected = new Map<string, 'all' | Set<string>>();
  private readonly byName: Map<string, NamedType>;
  /** Tipos com herança: projeção desligada, porque a classe filha estende a mãe (D18). */
  private readonly inheritance = new Set<string>();

  private readonly projected: boolean;

  constructor(model: ApiModel, projected: boolean) {
    this.projected = projected;
    this.byName = new Map(model.types.map((t) => [t.name, t]));
    for (const type of model.types) {
      if (type.kind === 'object' && type.parents.length > 0) {
        this.inheritance.add(type.name);
        for (const parent of type.parents) this.inheritance.add(parent);
      }
    }
  }

  type(name: string): NamedType | undefined {
    return this.byName.get(name);
  }

  /** O tipo inteiro, com tudo o que ele alcança. */
  all(ref: TypeRef | undefined): void {
    if (!ref) return;
    switch (ref.kind) {
      case 'array':
        return this.all(ref.items);
      case 'map':
        return this.all(ref.values);
      case 'named':
        return this.allNamed(ref.name);
      default:
        return;
    }
  }

  private allNamed(name: string): void {
    if (this.selected.get(name) === 'all') return;
    const type = this.byName.get(name);
    if (!type) return;
    this.selected.set(name, 'all');
    if (type.kind === 'object') {
      for (const parent of type.parents) this.allNamed(parent);
      for (const property of type.properties) this.all(property.type);
      if (type.additionalProperties.kind === 'typed') this.all(type.additionalProperties.type);
    } else if (type.kind === 'union') {
      for (const variant of type.variants) this.all(variant);
      for (const property of type.commonProperties) this.all(property.type);
    }
  }

  /** O tipo é necessário, mesmo sem nenhuma propriedade usada. */
  touch(name: string): void {
    const type = this.byName.get(name);
    if (!type) return;
    if (!this.projected || type.kind !== 'object' || this.inheritance.has(name) || type.additionalProperties.kind === 'typed') {
      this.allNamed(name);
      return;
    }
    if (!this.selected.has(name)) this.selected.set(name, new Set());
  }

  /** Os tipos nomeados alcançados só desembrulhando listas e mapas. */
  touchRef(ref: TypeRef | undefined): void {
    if (!ref) return;
    if (ref.kind === 'array') this.touchRef(ref.items);
    else if (ref.kind === 'map') this.touchRef(ref.values);
    else if (ref.kind === 'named') this.touch(ref.name);
  }

  use(owner: string, property: string): void {
    this.touch(owner);
    const current = this.selected.get(owner);
    if (current && current !== 'all') current.add(property);
  }

  isAll(name: string): boolean {
    return this.selected.get(name) === 'all';
  }

  result(): TypeUse[] {
    return [...this.selected.entries()]
      .map(([name, properties]): TypeUse => ({ name, properties: properties === 'all' ? 'all' : [...properties].sort() }))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  }
}

function ownerName(ref: TypeRef): string | undefined {
  if (ref.kind === 'array') return ownerName(ref.items);
  if (ref.kind === 'map') return ownerName(ref.values);
  return ref.kind === 'named' ? ref.name : undefined;
}

/**
 * Marca o que um campo usa: os objetos atravessados pelo caminho e a propriedade usada em cada
 * um. `value`: o valor do campo é lido ou escrito inteiro. `container`: só a lista é percorrida
 * ("Para cada"); os campos do item entram pelas ligações deles.
 */
function useField(selection: TypeSelection, model: ApiModel, operation: OperationModel, id: string, mode: 'value' | 'container'): void {
  const { side, path } = splitFieldId(id);
  if (side !== 'req' && side !== 'res') return;
  let current = fieldRoots(operation, side).find((r) => r.path === path || isAncestorPath(r.path, path));
  for (let depth = 0; current && depth < 32; depth++) {
    if (current.path === path) {
      if (mode === 'value') selection.all(current.type);
      else selection.touchRef(current.type);
      return;
    }
    const parent = current;
    const next = childrenOf(model, parent.type, parent.path)
      .filter((c) => c.path === path || isAncestorPath(c.path, path))
      .sort((a, b) => b.path.length - a.path.length)[0];
    if (!next) return;
    const owner = ownerName(parent.type);
    const ownerType = owner ? selection.type(owner) : undefined;
    if (ownerType?.kind === 'union') {
      selection.all({ kind: 'named', name: ownerType.name });
      return;
    }
    if (ownerType?.kind === 'object') {
      const property = next.path.endsWith(`.${next.label}`) ? next.label : undefined;
      if (property) selection.use(ownerType.name, property);
      else selection.touch(ownerType.name);
    }
    current = next;
  }
}

function principalTypes(model: ApiModel): TypeUse[] {
  const selection = new TypeSelection(model, false);
  for (const operation of model.operations) {
    for (const parameter of operation.parameters) selection.all(parameter.type);
    selection.all(mappableContent(operation.requestBody?.contents)?.type);
    for (const response of operation.responses) selection.all(mappableContent(response.contents)?.type);
  }
  return selection.result();
}

function errorType(model: ApiModel): string | undefined {
  const counts = new Map<string, number>();
  for (const operation of model.operations) {
    for (const response of operation.responses) {
      if (/^2/.test(response.status)) continue;
      const type = mappableContent(response.contents)?.type;
      if (type?.kind === 'named') counts.set(type.name, (counts.get(type.name) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0];
}

/** Monta o plano de geração do projeto. Sem principal legível, não há plano. */
export function buildPlan(project: ProjectFile, modelOf: (api: ProjectApi) => ApiModel | undefined): PlanResult {
  const diagnostics: GenerationDiagnostic[] = [];
  const principalApi = project.apis.find((a) => a.id === project.principalId);
  const principalModel = principalApi ? modelOf(principalApi) : undefined;
  if (!principalApi || !principalModel) {
    diagnostics.push({
      severity: 'error',
      code: 'generation-principal-missing',
      message: principalApi ? 'A spec da API principal não pôde ser lida.' : 'Escolha a API principal antes de gerar.',
    });
    return { diagnostics };
  }

  const models = new Map(project.apis.map((api) => [api.id, modelOf(api)]));
  const flows = Object.entries(project.flows)
    .filter(([, flow]) => !isEmptyFlow(flow))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

  // Validação: erros bloqueiam (D35); avisos viram TODO no código (D11).
  const analyses = new Map<string, ArrayPairing[]>();
  for (const [key, flow] of flows) {
    const analysis = analyzeFlow({ flowKey: key, flow, models, principal: { apiId: principalApi.id, model: principalModel } });
    analyses.set(key, analysis.pairings);
    for (const d of analysis.diagnostics) diagnostics.push({ severity: d.severity, code: d.code, message: d.message, flow: key });
  }
  for (const d of validateSettings({ ...project, flows: Object.fromEntries(flows) }, modelOf)) {
    diagnostics.push({ severity: d.severity, code: d.code, message: d.message, api: d.api });
  }

  // Secundárias chamadas e o que é usado de cada uma.
  const selections = new Map<string, TypeSelection>();
  const usedOperations = new Map<string, Set<string>>();
  const headersUsed = new Map<string, Set<string>>();
  const settingsOf = new Map<string, EffectiveSettings>();
  for (const api of project.apis) {
    const model = models.get(api.id);
    if (api.id === principalApi.id || !model) continue;
    const settings = effectiveSettings(api, model);
    settingsOf.set(api.id, settings);
    selections.set(api.id, new TypeSelection(model, settings.projection === 'used-fields'));
  }
  for (const [, flow] of flows) {
    for (const call of flow.calls) {
      const model = models.get(call.apiId);
      const selection = selections.get(call.apiId);
      const operation = model?.operations.find((o) => o.operationId === call.operationId);
      if (!model || !selection || !operation) continue;
      if (!usedOperations.has(call.apiId)) usedOperations.set(call.apiId, new Set());
      usedOperations.get(call.apiId)!.add(operation.operationId);
      for (const parameter of operation.parameters) selection.all(parameter.type);
      selection.touchRef(mappableContent(operation.requestBody?.contents)?.type);
      selection.touchRef(mappableContent(successResponse(operation)?.contents)?.type);

      const use = (ref: FieldRef, mode: 'value' | 'container') => {
        if (ref.node === call.id) useField(selection, model, operation, ref.field, mode);
      };
      for (const mapping of flow.mappings) {
        use(mapping.source, 'value');
        use(mapping.target, 'value');
        if (mapping.source.node === call.id && splitFieldId(mapping.source.field).path.startsWith('header.')) {
          if (!headersUsed.has(call.apiId)) headersUsed.set(call.apiId, new Set());
          headersUsed.get(call.apiId)!.add(operation.operationId);
        }
      }
      for (const other of flow.calls) if (other.guard) use(other.guard.field, 'value');
      for (const loop of flow.loops) use(loop.source, 'container');
    }
  }
  const clients: ClientPlan[] = [];
  for (const api of project.apis) {
    const model = models.get(api.id);
    const used = usedOperations.get(api.id);
    if (!model || !used) continue;
    clients.push({
      apiId: api.id,
      model,
      settings: settingsOf.get(api.id)!,
      operations: model.operations.filter((o) => used.has(o.operationId)).map((o) => o.operationId),
      types: selections.get(api.id)!.result(),
      headersUsed: model.operations.filter((o) => headersUsed.get(api.id)?.has(o.operationId)).map((o) => o.operationId),
    });
  }

  // Endpoints da principal.
  const groups = new Map<string, string[]>();
  const endpoints: EndpointPlan[] = [];
  for (const operation of principalModel.operations) {
    const group = operationGroup(operation);
    groups.set(group, [...(groups.get(group) ?? []), operation.operationId]);
    const flow = project.flows[operation.operationId];
    if (!flow || isEmptyFlow(flow)) {
      endpoints.push({ operationId: operation.operationId, group, implemented: false, flow: flow ?? emptyFlowShape(), calls: [], stages: [], loops: [], pairings: [] });
      continue;
    }
    endpoints.push(endpointPlan(operation.operationId, group, flow, analyses.get(operation.operationId) ?? [], settingsOf, diagnostics));
  }

  const plan: GenerationPlan = {
    project,
    principal: {
      apiId: principalApi.id,
      model: principalModel,
      codeName: defaultCodeName(principalModel.info.title, principalApi.id),
      groups: [...groups.entries()].map(([name, operations]) => ({ name, operations })),
      types: principalTypes(principalModel),
      ...(errorType(principalModel) ? { errorType: errorType(principalModel)! } : {}),
    },
    clients,
    endpoints,
    diagnostics,
  };
  return { plan, diagnostics };
}

function emptyFlowShape(): Flow {
  return { calls: [], loops: [], mappings: [], layout: { positions: {}, sizes: {}, toggled: {} }, streamingOff: [], nextCall: 1, nextLoop: 1 };
}

function endpointPlan(
  operationId: string,
  group: string,
  flow: Flow,
  pairings: ArrayPairing[],
  settingsOf: Map<string, EffectiveSettings>,
  diagnostics: GenerationDiagnostic[],
): EndpointPlan {
  const stageOf = callStages(flow);
  const calls: CallPlan[] = flow.calls
    .map((c) => ({
      id: c.id,
      apiId: c.apiId,
      operationId: c.operationId,
      stage: stageOf.get(c.id) ?? 1,
      ...(c.loop ? { loop: c.loop } : {}),
      ...(c.guard ? { guard: c.guard } : {}),
    }))
    .sort((a, b) => a.stage - b.stage || callNumber(a.id) - callNumber(b.id));
  const loopOfCall = new Map(flow.calls.filter((c) => c.loop).map((c) => [c.id, c.loop!]));

  const loops: LoopPlan[] = [];
  for (const loop of [...flow.loops].sort((a, b) => callNumber(a.id) - callNumber(b.id))) {
    const nested = loopOfCall.has(loop.source.node) || innermostArray(splitFieldId(loop.source.field).path) !== undefined;
    if (nested) {
      diagnostics.push({
        severity: 'error',
        code: 'generation-nested-loop',
        message: `O "Para cada" ${loop.id} percorre uma lista que já está dentro de outra lista ou de outro "Para cada"; isso ainda não é gerado.`,
        flow: operationId,
      });
    }
    const inner = calls.filter((c) => c.loop === loop.id);
    const byStage = new Map<number, string[]>();
    for (const call of inner) byStage.set(call.stage, [...(byStage.get(call.stage) ?? []), call.id]);
    const limits = inner.map((c) => settingsOf.get(c.apiId)?.concurrency ?? SETTINGS_DEFAULTS.concurrency);
    loops.push({
      id: loop.id,
      source: loop.source,
      ...(loop.target ? { target: loop.target } : {}),
      stages: [...byStage.entries()].sort((a, b) => a[0] - b[0]).map(([, ids]) => ids),
      concurrency: limits.length > 0 ? Math.min(...limits) : SETTINGS_DEFAULTS.concurrency,
    });
  }

  // Unidades de primeiro nível: chamadas fora de "Para cada" e "Para cada" com chamadas dentro.
  const units = new Map<number, UnitPlan[]>();
  const addUnit = (stage: number, unit: UnitPlan) => units.set(stage, [...(units.get(stage) ?? []), unit]);
  for (const call of calls) if (!call.loop) addUnit(call.stage, { kind: 'call', id: call.id });
  for (const loop of loops) {
    const inner = calls.filter((c) => c.loop === loop.id);
    if (inner.length > 0) addUnit(Math.min(...inner.map((c) => c.stage)), { kind: 'loop', id: loop.id });
  }
  const implemented =
    flow.calls.length > 0 || flow.mappings.some((m) => m.target.node === FIXED_NODES.output) || flow.loops.some((l) => l.target?.node === FIXED_NODES.output);

  return {
    operationId,
    group,
    implemented,
    flow,
    calls,
    stages: [...units.entries()].sort((a, b) => a[0] - b[0]).map(([, list]) => list),
    loops,
    pairings,
  };
}
