// scaffbuilder project file (D34).
//
// Stores the specs (the whole text, because the browser does not keep file paths), which one is
// the main API and, for each main API operation, the flow: calls to the secondary APIs,
// for-each nodes (D9), guards, links between fields and the canvas layout. It is written with
// keys in alphabetical order, to give a clean git diff, and old versions of the format are
// migrated on open.

import { normalizeSettings, type ApiSettings } from './settings.ts';

export const PROJECT_FORMAT = 'scaffbuilder-project';
export const PROJECT_FORMAT_VERSION = 6;

export interface ProjectApi {
  /** Unique identifier within the project. */
  id: string;
  fileName: string;
  text: string;
  /** API settings (only meaningful for secondary APIs); absent = everything at the default. */
  settings?: ApiSettings;
}

export interface XY {
  x: number;
  y: number;
}

/** Nodes every flow has: the input and output of the main API operation, and the Context (D7). */
export const FIXED_NODES = { input: 'input', output: 'output', context: 'context' } as const;

/** A field of a flow node; `field` follows the addressing in `fields.ts`. */
export interface FieldRef {
  node: string;
  field: string;
}

export type GuardValue = string | number | boolean;
export type GuardOperator = 'equals' | 'notEquals' | 'in' | 'isTrue' | 'isFalse' | 'exists' | 'notExists';

/** Guard of a call (D9): the call only happens if `field` satisfies the operator. */
export interface Guard {
  field: FieldRef;
  operator: GuardOperator;
  /** Value for `equals` and `notEquals`; list of values for `in`. */
  value?: GuardValue | GuardValue[];
}

/** Call to an operation of a secondary API. */
export interface Call {
  id: string;
  apiId: string;
  operationId: string;
  /** For-each node inside which the call runs, once per item. */
  loop?: string;
  guard?: Guard;
}

/**
 * For-each node (D9): runs the calls inside it once per item of the `source` list. The fields
 * mapped to the items of `target` build one element of that list per item.
 */
export interface Loop {
  id: string;
  /** List field (without `[]`) the items come from: `{ node: 'call-1', field: 'res:body.data' }`. */
  source: FieldRef;
  /** List field that receives one element per item. */
  target?: FieldRef;
}

export interface Mapping {
  id: string;
  source: FieldRef;
  target: FieldRef;
}

/**
 * Functions of the transform catalog (D10) and the enum value table (D42). Converting one type
 * into another is not a function: the link itself converts (D45).
 */
export const TRANSFORM_FUNCTIONS = ['formatNumber', 'formatDate', 'concat', 'constant', 'default', 'coalesce', 'enumTable', 'code'] as const;
export type TransformFunction = (typeof TRANSFORM_FUNCTIONS)[number];

export const ROUNDING_MODES = ['HALF_UP', 'HALF_EVEN', 'DOWN', 'UP', 'FLOOR', 'CEILING'] as const;
export type RoundingMode = (typeof ROUNDING_MODES)[number];

/**
 * Transform node (D10): a pure function with linked inputs and one output. The value is
 * computed where the output is used, in the scope of whatever uses it (per item, inside lists).
 */
export interface Transform {
  id: string;
  fn: TransformFunction;
  /** Input names of `concat`, `coalesce` and `code`; the other functions have fixed inputs. */
  inputs?: string[];
  /** `formatNumber`: decimal places and rounding. */
  decimals?: number;
  rounding?: RoundingMode;
  /** `formatDate`: pattern (`dd/MM/yyyy`). */
  pattern?: string;
  /** `concat`: separator. */
  separator?: string;
  /** `constant` and `default`: the value, as text. */
  value?: string;
  /** `enumTable`: source value → target value. */
  table?: Record<string, string>;
  /** `code`: the snippet and the language it was written in; the core does not interpret it. */
  code?: string;
  language?: string;
}

export interface Size {
  width: number;
  height: number;
}

export interface FlowLayout {
  /** Node positions; for calls inside a for-each node, relative to it. */
  positions: Record<string, XY>;
  /** Size of the resizable nodes (for-each). */
  sizes: Record<string, Size>;
  /** Per node, the paths whose expanded/collapsed state differs from the canvas default. */
  toggled: Record<string, string[]>;
}

export interface Flow {
  calls: Call[];
  loops: Loop[];
  transforms: Transform[];
  mappings: Mapping[];
  layout: FlowLayout;
  /** Target lists with streaming turned off by the user (D30), as `node|field`. */
  streamingOff: string[];
  /** Next call, for-each and transform numbers; they are not reused, so ids stay stable. */
  nextCall: number;
  nextLoop: number;
  nextTransform: number;
}

export interface ProjectFile {
  format: typeof PROJECT_FORMAT;
  formatVersion: typeof PROJECT_FORMAT_VERSION;
  apis: ProjectApi[];
  principalId?: string;
  /** Key: `operationId` of the main API operation. */
  flows: Record<string, Flow>;
  selectedOperationId?: string;
  /** Code generation target and options; each Factory reads its own options (D2). */
  generation?: GenerationSettings;
}

export interface GenerationSettings {
  /** Factory id: `java-quarkus`. */
  target: string;
  /** Target options, as the Factory saved them; it fills in whatever is missing. */
  options: Record<string, unknown>;
}

export type ProjectParseResult =
  | { ok: true; project: ProjectFile; migratedFrom?: number; warnings: string[] }
  | { ok: false; error: string };

/** JSON with keys in alphabetical order and 2-space indentation. */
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
  return {
    calls: [],
    loops: [],
    transforms: [],
    mappings: [],
    layout: { positions: {}, sizes: {}, toggled: {} },
    streamingOff: [],
    nextCall: 1,
    nextLoop: 1,
    nextTransform: 1,
  };
}

/** Key of a field used in lists such as `streamingOff`. */
export function fieldKey(ref: FieldRef): string {
  return `${ref.node}|${ref.field}`;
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
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1 || version > PROJECT_FORMAT_VERSION) {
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
    apis: apis.map((a) => {
      const settings = normalizeSettings(a.settings);
      return { id: a.id as string, fileName: a.fileName as string, text: a.text as string, ...(settings ? { settings } : {}) };
    }),
    flows,
    ...(typeof data.principalId === 'string' ? { principalId: data.principalId } : {}),
    ...(typeof data.selectedOperationId === 'string' ? { selectedOperationId: data.selectedOperationId } : {}),
  };
  const generation = data.generation;
  if (isRecord(generation) && typeof generation.target === 'string') {
    project.generation = { target: generation.target, options: isRecord(generation.options) ? generation.options : {} };
  }
  return { ok: true, project, warnings, ...(version !== PROJECT_FORMAT_VERSION ? { migratedFrom: version } : {}) };
}

function isXY(value: unknown): value is XY {
  return isRecord(value) && typeof value.x === 'number' && typeof value.y === 'number';
}

function isFieldRef(value: unknown): value is FieldRef {
  return isRecord(value) && typeof value.node === 'string' && typeof value.field === 'string';
}

const GUARD_OPERATORS = new Set<string>(['equals', 'notEquals', 'in', 'isTrue', 'isFalse', 'exists', 'notExists']);

function isGuardValue(value: unknown): value is GuardValue {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

function normalizeGuard(raw: unknown): Guard | undefined {
  if (!isRecord(raw) || !isFieldRef(raw.field) || typeof raw.operator !== 'string' || !GUARD_OPERATORS.has(raw.operator)) {
    return undefined;
  }
  const value = Array.isArray(raw.value) ? raw.value.filter(isGuardValue) : isGuardValue(raw.value) ? raw.value : undefined;
  return {
    field: { node: raw.field.node, field: raw.field.field },
    operator: raw.operator as GuardOperator,
    ...(value !== undefined ? { value } : {}),
  };
}

/** Fills in missing values and discards invalid entries of a flow read from a file. */
export function normalizeFlow(raw: unknown, key: string, warnings: string[]): Flow {
  const flow = emptyFlow();
  if (!isRecord(raw)) return flow;
  let dropped = 0;

  for (const call of Array.isArray(raw.calls) ? raw.calls : []) {
    if (isRecord(call) && typeof call.id === 'string' && typeof call.apiId === 'string' && typeof call.operationId === 'string') {
      const guard = call.guard === undefined ? undefined : normalizeGuard(call.guard);
      if (call.guard !== undefined && !guard) dropped++;
      flow.calls.push({
        id: call.id,
        apiId: call.apiId,
        operationId: call.operationId,
        ...(typeof call.loop === 'string' ? { loop: call.loop } : {}),
        ...(guard ? { guard } : {}),
      });
    } else dropped++;
  }
  for (const loop of Array.isArray(raw.loops) ? raw.loops : []) {
    if (isRecord(loop) && typeof loop.id === 'string' && isFieldRef(loop.source)) {
      flow.loops.push({
        id: loop.id,
        source: { node: loop.source.node, field: loop.source.field },
        ...(isFieldRef(loop.target) ? { target: { node: loop.target.node, field: loop.target.field } } : {}),
      });
    } else dropped++;
  }
  // `convert` left the catalog (2026-12-17): the link converts on its own (D45). Whatever went
  // through it now links the source directly to the targets.
  const converters = new Set<string>();
  for (const transform of Array.isArray(raw.transforms) ? raw.transforms : []) {
    if (isRecord(transform) && transform.fn === 'convert' && typeof transform.id === 'string') {
      converters.add(transform.id);
      continue;
    }
    const normalized = normalizeTransform(transform);
    if (normalized) flow.transforms.push(normalized);
    else dropped++;
  }
  for (const mapping of Array.isArray(raw.mappings) ? raw.mappings : []) {
    if (isRecord(mapping) && isFieldRef(mapping.source) && isFieldRef(mapping.target)) {
      const source = { node: mapping.source.node, field: mapping.source.field };
      const target = { node: mapping.target.node, field: mapping.target.field };
      flow.mappings.push({ id: mappingId(source, target), source, target });
    } else dropped++;
  }
  if (converters.size > 0) {
    const replaced: Mapping[] = [];
    for (const id of converters) {
      const source = flow.mappings.find((m) => m.target.node === id)?.source;
      for (const m of flow.mappings) {
        if (m.source.node === id && source) replaced.push({ id: mappingId(source, m.target), source, target: m.target });
      }
    }
    flow.mappings = [...flow.mappings.filter((m) => !converters.has(m.source.node) && !converters.has(m.target.node)), ...replaced];
    warnings.push(`Fluxo ${key}: ${converters.size} transformação(ões) "Converter" viraram ligações diretas; a ligação já converte sozinha.`);
  }
  const layout = isRecord(raw.layout) ? raw.layout : {};
  for (const [node, position] of Object.entries(isRecord(layout.positions) ? layout.positions : {})) {
    if (isXY(position) && !converters.has(node)) flow.layout.positions[node] = { x: position.x, y: position.y };
  }
  for (const [node, paths] of Object.entries(isRecord(layout.toggled) ? layout.toggled : {})) {
    if (Array.isArray(paths)) flow.layout.toggled[node] = paths.filter((p): p is string => typeof p === 'string');
  }
  for (const [node, size] of Object.entries(isRecord(layout.sizes) ? layout.sizes : {})) {
    if (isRecord(size) && typeof size.width === 'number' && typeof size.height === 'number') {
      flow.layout.sizes[node] = { width: size.width, height: size.height };
    }
  }
  flow.streamingOff = Array.isArray(raw.streamingOff) ? raw.streamingOff.filter((k): k is string => typeof k === 'string') : [];
  const highest = (prefix: string, ids: string[]) =>
    Math.max(0, ...ids.map((id) => Number(new RegExp(`^${prefix}-(\\d+)$`).exec(id)?.[1] ?? 0)));
  flow.nextCall = Math.max(typeof raw.nextCall === 'number' ? raw.nextCall : 1, highest('call', flow.calls.map((c) => c.id)) + 1);
  flow.nextLoop = Math.max(typeof raw.nextLoop === 'number' ? raw.nextLoop : 1, highest('loop', flow.loops.map((l) => l.id)) + 1);
  flow.nextTransform = Math.max(
    typeof raw.nextTransform === 'number' ? raw.nextTransform : 1,
    highest('transform', flow.transforms.map((t) => t.id)) + 1,
  );

  if (dropped > 0) warnings.push(`Fluxo ${key}: ${dropped} entrada(s) inválida(s) foram descartadas.`);
  return flow;
}

function normalizeTransform(raw: unknown): Transform | undefined {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !TRANSFORM_FUNCTIONS.includes(raw.fn as TransformFunction)) return undefined;
  const text = (key: string) => (typeof raw[key] === 'string' ? { [key]: raw[key] as string } : {});
  const table = isRecord(raw.table)
    ? Object.fromEntries(Object.entries(raw.table).filter((e): e is [string, string] => typeof e[1] === 'string'))
    : undefined;
  return {
    id: raw.id,
    fn: raw.fn as TransformFunction,
    ...(Array.isArray(raw.inputs) ? { inputs: raw.inputs.filter((i): i is string => typeof i === 'string') } : {}),
    ...(typeof raw.decimals === 'number' && Number.isInteger(raw.decimals) ? { decimals: raw.decimals } : {}),
    ...(ROUNDING_MODES.includes(raw.rounding as RoundingMode) ? { rounding: raw.rounding as RoundingMode } : {}),
    ...text('pattern'),
    ...text('separator'),
    ...text('value'),
    ...(table ? { table } : {}),
    ...text('code'),
    ...text('language'),
  };
}

const V1_NODE_IDS: Record<string, string> = { entrada: 'input', saida: 'output', contexto: 'context' };

function migrateNodeIdV1(id: string): string {
  return V1_NODE_IDS[id] ?? id.replace(/^chamada-(\d+)$/, 'call-$1');
}

/**
 * Format 1 (the web app's provisional one): nodes with Portuguese ids (`entrada`, `saida`,
 * `contexto`, `chamada-N`), call positions inside the call and a loose layout on the canvas.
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
