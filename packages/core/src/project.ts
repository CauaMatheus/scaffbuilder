// Arquivo de projeto do scaffbuilder (D34).
//
// Guarda as specs (o texto inteiro, porque o browser não guarda o caminho dos arquivos), qual
// é a principal e, para cada operação da principal, o fluxo: chamadas às secundárias,
// ligações entre campos e o layout do canvas. É gravado com chaves em ordem alfabética, para
// dar diff limpo no git, e versões antigas do formato são migradas ao abrir.

export const PROJECT_FORMAT = 'scaffbuilder-project';
export const PROJECT_FORMAT_VERSION = 2;

export interface ProjectApi {
  /** Identificador único no projeto; vira prefixo de classes em colisões de nome (D22). */
  id: string;
  fileName: string;
  text: string;
}

export interface XY {
  x: number;
  y: number;
}

/** Nós que todo fluxo tem: a entrada e a saída da operação da principal, e o Contexto (D7). */
export const FIXED_NODES = { input: 'input', output: 'output', context: 'context' } as const;

/** Um campo de um nó do fluxo; `field` segue o endereçamento de `fields.ts`. */
export interface FieldRef {
  node: string;
  field: string;
}

/** Chamada a uma operação de uma API secundária. */
export interface Call {
  id: string;
  apiId: string;
  operationId: string;
}

export interface Mapping {
  id: string;
  source: FieldRef;
  target: FieldRef;
}

export interface FlowLayout {
  positions: Record<string, XY>;
  /** Por nó, os caminhos cujo estado aberto/fechado difere do padrão do canvas. */
  toggled: Record<string, string[]>;
}

export interface Flow {
  calls: Call[];
  mappings: Mapping[];
  layout: FlowLayout;
  /** Próximo número de chamada; números não são reaproveitados, para os ids ficarem estáveis. */
  nextCall: number;
}

export interface ProjectFile {
  format: typeof PROJECT_FORMAT;
  formatVersion: typeof PROJECT_FORMAT_VERSION;
  apis: ProjectApi[];
  principalId?: string;
  /** Chave: `operationId` da operação da principal. */
  flows: Record<string, Flow>;
  selectedOperationId?: string;
}

export type ProjectParseResult =
  | { ok: true; project: ProjectFile; migratedFrom?: number; warnings: string[] }
  | { ok: false; error: string };

/** JSON com chaves em ordem alfabética e indentação de 2 espaços. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(sortKeys(value), null, 2);
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortKeys(value[key])]),
    );
  }
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function emptyFlow(): Flow {
  return { calls: [], mappings: [], layout: { positions: {}, toggled: {} }, nextCall: 1 };
}

export function mappingId(source: FieldRef, target: FieldRef): string {
  return `${source.node}|${source.field}->${target.node}|${target.field}`;
}

export function serializeProject(project: Omit<ProjectFile, 'format' | 'formatVersion'>): string {
  return `${stableStringify({ ...project, format: PROJECT_FORMAT, formatVersion: PROJECT_FORMAT_VERSION })}\n`;
}

export function parseProject(text: string): ProjectParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'O arquivo não é um JSON válido.' };
  }
  if (!isRecord(data) || data.format !== PROJECT_FORMAT) {
    return { ok: false, error: 'O arquivo não é um projeto do scaffbuilder.' };
  }
  const version = data.formatVersion;
  if (version !== 1 && version !== PROJECT_FORMAT_VERSION) {
    return { ok: false, error: `Versão de projeto ${String(version)} não suportada.` };
  }

  const apis = Array.isArray(data.apis) ? data.apis : [];
  if (!apis.every((a) => isRecord(a) && typeof a.id === 'string' && typeof a.fileName === 'string' && typeof a.text === 'string')) {
    return { ok: false, error: 'O projeto tem specs sem id, nome de arquivo ou conteúdo.' };
  }

  const warnings: string[] = [];
  const rawFlows = version === 1 ? migrateFlowsV1(data.canvases) : data.flows;
  const flows: Record<string, Flow> = {};
  for (const [key, raw] of Object.entries(isRecord(rawFlows) ? rawFlows : {})) {
    flows[key] = normalizeFlow(raw, key, warnings);
  }

  const project: ProjectFile = {
    format: PROJECT_FORMAT,
    formatVersion: PROJECT_FORMAT_VERSION,
    apis: apis.map((a) => ({ id: a.id as string, fileName: a.fileName as string, text: a.text as string })),
    flows,
    ...(typeof data.principalId === 'string' ? { principalId: data.principalId } : {}),
    ...(typeof data.selectedOperationId === 'string' ? { selectedOperationId: data.selectedOperationId } : {}),
  };
  return { ok: true, project, warnings, ...(version === 1 ? { migratedFrom: 1 } : {}) };
}

function isXY(value: unknown): value is XY {
  return isRecord(value) && typeof value.x === 'number' && typeof value.y === 'number';
}

function isFieldRef(value: unknown): value is FieldRef {
  return isRecord(value) && typeof value.node === 'string' && typeof value.field === 'string';
}

/** Completa valores ausentes e descarta entradas inválidas de um fluxo lido de arquivo. */
export function normalizeFlow(raw: unknown, key: string, warnings: string[]): Flow {
  const flow = emptyFlow();
  if (!isRecord(raw)) return flow;
  let dropped = 0;

  for (const call of Array.isArray(raw.calls) ? raw.calls : []) {
    if (isRecord(call) && typeof call.id === 'string' && typeof call.apiId === 'string' && typeof call.operationId === 'string') {
      flow.calls.push({ id: call.id, apiId: call.apiId, operationId: call.operationId });
    } else dropped++;
  }
  for (const mapping of Array.isArray(raw.mappings) ? raw.mappings : []) {
    if (isRecord(mapping) && isFieldRef(mapping.source) && isFieldRef(mapping.target)) {
      const source = { node: mapping.source.node, field: mapping.source.field };
      const target = { node: mapping.target.node, field: mapping.target.field };
      flow.mappings.push({ id: mappingId(source, target), source, target });
    } else dropped++;
  }
  const layout = isRecord(raw.layout) ? raw.layout : {};
  for (const [node, position] of Object.entries(isRecord(layout.positions) ? layout.positions : {})) {
    if (isXY(position)) flow.layout.positions[node] = { x: position.x, y: position.y };
  }
  for (const [node, paths] of Object.entries(isRecord(layout.toggled) ? layout.toggled : {})) {
    if (Array.isArray(paths)) flow.layout.toggled[node] = paths.filter((p): p is string => typeof p === 'string');
  }
  const highest = Math.max(0, ...flow.calls.map((c) => Number(/^call-(\d+)$/.exec(c.id)?.[1] ?? 0)));
  flow.nextCall = Math.max(typeof raw.nextCall === 'number' ? raw.nextCall : 1, highest + 1);

  if (dropped > 0) warnings.push(`Fluxo ${key}: ${dropped} entrada(s) inválida(s) foram descartadas.`);
  return flow;
}

const V1_NODE_IDS: Record<string, string> = { entrada: 'input', saida: 'output', contexto: 'context' };

function migrateNodeIdV1(id: string): string {
  return V1_NODE_IDS[id] ?? id.replace(/^chamada-(\d+)$/, 'call-$1');
}

/**
 * Formato 1 (o provisório do app web): nós com ids em português (`entrada`, `saida`,
 * `contexto`, `chamada-N`), posição das chamadas dentro da chamada e layout solto no canvas.
 */
export function migrateFlowsV1(canvases: unknown): Record<string, unknown> {
  if (!isRecord(canvases)) return {};
  const flows: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(canvases)) {
    if (!isRecord(raw)) continue;
    const positions: Record<string, unknown> = {};
    for (const [node, position] of Object.entries(isRecord(raw.positions) ? raw.positions : {})) {
      positions[migrateNodeIdV1(node)] = position;
    }
    const calls = (Array.isArray(raw.calls) ? raw.calls : []).filter(isRecord).map((call) => {
      const id = typeof call.id === 'string' ? migrateNodeIdV1(call.id) : call.id;
      if (typeof id === 'string' && isXY(call.position)) positions[id] = call.position;
      return { id, apiId: call.apiId, operationId: call.operationId };
    });
    const mappings = (Array.isArray(raw.mappings) ? raw.mappings : []).filter(isRecord).map((mapping) => ({
      source: isFieldRef(mapping.source) ? { ...mapping.source, node: migrateNodeIdV1(mapping.source.node) } : mapping.source,
      target: isFieldRef(mapping.target) ? { ...mapping.target, node: migrateNodeIdV1(mapping.target.node) } : mapping.target,
    }));
    const toggled = Object.fromEntries(
      Object.entries(isRecord(raw.toggled) ? raw.toggled : {}).map(([node, paths]) => [migrateNodeIdV1(node), paths]),
    );
    flows[key] = { calls, mappings, layout: { positions, toggled }, nextCall: raw.nextCall };
  }
  return flows;
}
