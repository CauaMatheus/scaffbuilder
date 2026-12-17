// Nós de transformação (D10) e tabela de valores de enum (D42): entradas e saída de cada função,
// os tipos que entram e saem e o que cada função exige. A validação do fluxo e as Factories usam
// esta análise; o código de cada função fica com a Factory.

import type { Severity } from './diagnostics.ts';
import { splitFieldId } from './fields.ts';
import type { ApiModel, EnumType, TypeRef } from './model.ts';
import type { ConvertTarget, FieldRef, Flow, Transform, TransformFunction } from './project.ts';

/** Campo de saída de todo nó de transformação. */
export const TRANSFORM_OUTPUT = 'out:valor';

export const TRANSFORM_LABELS: Record<TransformFunction, string> = {
  convert: 'Converter',
  formatNumber: 'Formatar número',
  formatDate: 'Formatar data',
  concat: 'Concatenar',
  constant: 'Constante',
  default: 'Valor padrão',
  coalesce: 'Primeiro não nulo',
  enumTable: 'Tabela de valores',
  code: 'Código livre',
};

/** Funções com entradas que a pessoa acrescenta (e, no código livre, nomeia). */
export const VARIADIC_FUNCTIONS: ReadonlySet<TransformFunction> = new Set(['concat', 'coalesce', 'code']);

/** Nomes das entradas de um nó, na ordem. */
export function transformPorts(transform: Pick<Transform, 'fn' | 'inputs'>): string[] {
  switch (transform.fn) {
    case 'constant':
      return [];
    case 'concat':
    case 'coalesce':
      return transform.inputs ?? ['1', '2'];
    case 'code':
      return transform.inputs ?? ['valor'];
    default:
      return ['valor'];
  }
}

export function transformInputField(port: string): string {
  return `in:${port}`;
}

/** Valores iniciais de um nó novo de cada função. */
export function transformDefaults(fn: TransformFunction): Omit<Transform, 'id' | 'fn'> {
  switch (fn) {
    case 'formatNumber':
      return { decimals: 2, rounding: 'HALF_EVEN' };
    case 'formatDate':
      return { pattern: 'dd/MM/yyyy' };
    case 'concat':
      return { inputs: ['1', '2'], separator: ' ' };
    case 'coalesce':
      return { inputs: ['1', '2'] };
    case 'code':
      return { inputs: ['valor'], language: 'java', code: '' };
    case 'enumTable':
      return { table: {} };
    default:
      return {};
  }
}

/** Nome de entrada válido para o código livre: vira nome de parâmetro. */
export function isPortName(name: string): boolean {
  return /^[A-Za-z][A-Za-z0-9]*$/.test(name);
}

/** Tipo de um valor, com a API dona (para tipos nomeados, como enums). */
export interface TypedValue {
  apiId: string;
  model: ApiModel;
  type: TypeRef;
}

export interface TransformProblem {
  severity: Severity;
  message: string;
}

export interface TransformAnalysis {
  transform: Transform;
  /** Origem ligada a cada entrada. */
  sources: Map<string, FieldRef>;
  /** Tipo de cada entrada ligada (`undefined` se não deu para saber). */
  inputs: Map<string, TypedValue | undefined>;
  /** Tipo da saída (`undefined` se não deu para saber; há um problema explicando). */
  output?: TypedValue;
  /** Campos de dados (não transformações) de onde vêm, no fim, as entradas. */
  effectiveSources: FieldRef[];
  /** Campos de dados (não transformações) que recebem, no fim, a saída. */
  finalTargets: FieldRef[];
  problems: TransformProblem[];
}

function primitive(type: 'string' | 'integer' | 'number' | 'boolean', format?: string): TypeRef {
  return { kind: 'primitive', type, ...(format ? { format } : {}) };
}

const CONVERT_TARGET_TYPES: Record<ConvertTarget, TypeRef> = {
  string: primitive('string'),
  integer: primitive('integer', 'int32'),
  int64: primitive('integer', 'int64'),
  number: primitive('number'),
  boolean: primitive('boolean'),
  date: primitive('string', 'date'),
  'date-time': primitive('string', 'date-time'),
  uuid: primitive('string', 'uuid'),
};

function enumOf(value: TypedValue | undefined): EnumType | undefined {
  if (value?.type.kind !== 'named') return undefined;
  const name = value.type.name;
  const type = value.model.types.find((t) => t.name === name);
  return type?.kind === 'enum' ? type : undefined;
}

function isScalar(value: TypedValue | undefined): boolean {
  return value?.type.kind === 'primitive' || !!enumOf(value);
}

/** Descrição curta de um tipo, para mensagens. */
export function describeType(value: TypedValue | undefined): string {
  if (!value) return 'desconhecido';
  const type = value.type;
  if (type.kind === 'primitive') return type.format ? `${type.type}(${type.format})` : type.type;
  if (type.kind === 'named') return type.name;
  if (type.kind === 'array') return 'lista';
  if (type.kind === 'map') return 'mapa';
  return 'qualquer';
}

/**
 * "Converter" sabe ir de `from` para `to`? Texto vira qualquer valor simples ou enum; números
 * mudam de largura; o resto (para texto, data/hora para data) a geração já converte sozinha (D45).
 */
export function convertible(from: TypedValue, to: TypedValue): boolean {
  const s = from.type;
  const t = to.type;
  const toEnum = enumOf(to);
  const fromEnum = enumOf(from);
  // Texto comum (inclusive com formatos como `double`, de valores em dinheiro) vira qualquer valor simples.
  const plainText = s.kind === 'primitive' && s.type === 'string' && !['date', 'date-time', 'uuid'].includes(s.format ?? '');
  if (plainText) return t.kind === 'primitive' || (!!toEnum && toEnum.base === 'string');
  if (s.kind === 'primitive' && t.kind === 'primitive') {
    if (t.type === 'string' && !t.format) return true;
    if ((s.type === 'integer' || s.type === 'number') && (t.type === 'integer' || t.type === 'number')) return true;
    if (s.type === 'string' && (s.format === 'date' || s.format === 'date-time' || s.format === 'uuid')) {
      return t.type === 'string' && (t.format === 'date' || t.format === s.format);
    }
    return s.type === t.type;
  }
  if (fromEnum && t.kind === 'primitive' && t.type === 'string' && !t.format) return true;
  return false;
}

/** Por que `value` não serve como valor de `type`, ou `undefined` se serve. */
export function constantProblem(value: string, typed: TypedValue): string | undefined {
  const enumType = enumOf(typed);
  if (enumType) {
    return enumType.values.map(String).includes(value) ? undefined : `"${value}" não é um valor de ${typed.type.kind === 'named' ? typed.type.name : 'enum'}`;
  }
  const type = typed.type;
  if (type.kind !== 'primitive') return `um valor fixo precisa de um tipo simples, não ${describeType(typed)}`;
  switch (type.type) {
    case 'integer':
      return /^-?\d+$/.test(value) ? undefined : `"${value}" não é um número inteiro`;
    case 'number':
      return /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(value) ? undefined : `"${value}" não é um número`;
    case 'boolean':
      return value === 'true' || value === 'false' ? undefined : `"${value}" não é true nem false`;
    case 'string':
      if (type.format === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? undefined : `"${value}" não é uma data (AAAA-MM-DD)`;
      if (type.format === 'date-time') {
        return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(value) && !Number.isNaN(Date.parse(value))
          ? undefined
          : `"${value}" não é uma data/hora com fuso (2026-01-31T10:00:00Z)`;
      }
      if (type.format === 'uuid') return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(value) ? undefined : `"${value}" não é um UUID`;
      return undefined;
  }
}

/**
 * Analisa os nós de transformação de um fluxo. `resolve` devolve o tipo de um campo de um nó de
 * dados (entrada, Contexto, chamada ou saída); as transformações são resolvidas aqui.
 */
export function analyzeTransforms(
  flow: Flow,
  resolve: (ref: FieldRef) => TypedValue | undefined,
  principal: { apiId: string; model: ApiModel },
): Map<string, TransformAnalysis> {
  const byId = new Map(flow.transforms.map((t) => [t.id, t]));
  const isTransform = (node: string) => byId.has(node);
  const incoming = new Map<string, Map<string, FieldRef>>();
  const outgoing = new Map<string, FieldRef[]>();
  for (const mapping of flow.mappings) {
    if (isTransform(mapping.target.node)) {
      const { side, path } = splitFieldId(mapping.target.field);
      if (side === 'in') {
        if (!incoming.has(mapping.target.node)) incoming.set(mapping.target.node, new Map());
        incoming.get(mapping.target.node)!.set(path, mapping.source);
      }
    }
    if (isTransform(mapping.source.node) && mapping.source.field === TRANSFORM_OUTPUT) {
      outgoing.set(mapping.source.node, [...(outgoing.get(mapping.source.node) ?? []), mapping.target]);
    }
  }

  const string: TypedValue = { ...principal, type: primitive('string') };
  const outputs = new Map<string, TypedValue | undefined>();
  const visiting = new Set<string>();

  /** Tipo de uma origem: campo de dados ou saída de outra transformação. */
  const typeOf = (ref: FieldRef): TypedValue | undefined => (isTransform(ref.node) ? outputOf(ref.node) : resolve(ref));

  /** Primeiro campo de dados que recebe a saída diretamente. */
  const directTarget = (id: string): TypedValue | undefined => {
    for (const target of outgoing.get(id) ?? []) {
      if (!isTransform(target.node)) {
        const typed = resolve(target);
        if (typed) return typed;
      }
    }
    return undefined;
  };

  function outputOf(id: string): TypedValue | undefined {
    if (outputs.has(id)) return outputs.get(id);
    if (visiting.has(id)) return undefined; // ciclo: apontado pela validação
    visiting.add(id);
    const transform = byId.get(id)!;
    const first = (incoming.get(id) ?? new Map<string, FieldRef>()).values().next().value as FieldRef | undefined;
    let output: TypedValue | undefined;
    switch (transform.fn) {
      case 'formatNumber':
      case 'formatDate':
      case 'concat':
        output = string;
        break;
      case 'default':
      case 'coalesce':
        output = first ? typeOf(first) : undefined;
        break;
      case 'convert':
        output = directTarget(id) ?? (transform.to ? { ...principal, type: CONVERT_TARGET_TYPES[transform.to] } : undefined);
        break;
      case 'constant':
        output = directTarget(id) ?? string;
        break;
      case 'enumTable':
      case 'code':
        output = directTarget(id);
        break;
    }
    visiting.delete(id);
    outputs.set(id, output);
    return output;
  }

  const collect = (id: string, direction: 'sources' | 'targets', seen = new Set<string>()): FieldRef[] => {
    if (seen.has(id)) return [];
    seen.add(id);
    const refs = direction === 'sources' ? [...(incoming.get(id)?.values() ?? [])] : (outgoing.get(id) ?? []);
    return refs.flatMap((ref) => (isTransform(ref.node) ? collect(ref.node, direction, seen) : [ref]));
  };

  const result = new Map<string, TransformAnalysis>();
  for (const transform of flow.transforms) {
    const sources = incoming.get(transform.id) ?? new Map<string, FieldRef>();
    const inputs = new Map<string, TypedValue | undefined>([...sources].map(([port, ref]) => [port, typeOf(ref)]));
    const output = outputOf(transform.id);
    const problems: TransformProblem[] = [];
    const problem = (severity: Severity, message: string) => problems.push({ severity, message });
    const label = `${TRANSFORM_LABELS[transform.fn]} (${transform.id})`;
    const ports = transformPorts(transform);
    const value = inputs.get('valor');

    if (transform.fn === 'code') {
      const invalid = ports.filter((p) => !isPortName(p));
      if (invalid.length > 0) problem('error', `${label}: entradas precisam de nomes simples (letras e números): ${invalid.join(', ')}.`);
      if (new Set(ports).size !== ports.length) problem('error', `${label}: há entradas com o mesmo nome.`);
    }
    const unlinked = ports.filter((p) => !sources.has(p));
    if (transform.fn === 'concat' || transform.fn === 'coalesce') {
      if (sources.size === 0) problem('warning', `${label} não tem entradas ligadas; a saída fica nula.`);
    } else if (unlinked.length > 0) {
      problem('warning', `${label}: ${unlinked.map((p) => `"${p}"`).join(', ')} sem ligação; ${transform.fn === 'code' ? 'o parâmetro fica nulo' : 'a saída fica nula'}.`);
    }
    if ((outgoing.get(transform.id) ?? []).length === 0) problem('info', `${label} não é usada: ligue a saída a um campo.`);

    switch (transform.fn) {
      case 'convert':
        if (!output) problem('error', `${label}: ligue a saída a um campo ou escolha o tipo de destino.`);
        else if (value && !convertible(value, output)) {
          problem('error', `${label} não converte ${describeType(value)} em ${describeType(output)}.${enumOf(value) && enumOf(output) ? ' Para enums, use a tabela de valores (D42).' : ''}`);
        }
        break;
      case 'formatNumber': {
        const ok = value?.type.kind === 'primitive' && (value.type.type === 'integer' || value.type.type === 'number' || (value.type.type === 'string' && !value.type.format));
        if (value && !ok) problem('error', `${label} formata números (ou texto com número), não ${describeType(value)}.`);
        if (transform.decimals === undefined || transform.decimals < 0 || transform.decimals > 20) problem('error', `${label}: casas decimais devem ficar entre 0 e 20.`);
        break;
      }
      case 'formatDate': {
        const ok = value?.type.kind === 'primitive' && value.type.type === 'string' && (value.type.format === 'date' || value.type.format === 'date-time');
        if (value && !ok) problem('error', `${label} formata datas e datas/horas, não ${describeType(value)}.`);
        if (!transform.pattern?.trim()) problem('error', `${label}: informe o padrão da data (ex.: dd/MM/yyyy).`);
        break;
      }
      case 'concat':
        for (const [port, typed] of inputs) {
          if (typed && !isScalar(typed)) problem('error', `${label}: a entrada "${port}" é ${describeType(typed)}; só valores simples são concatenados.`);
        }
        break;
      case 'constant': {
        if (transform.value === undefined) problem('error', `${label}: informe o valor.`);
        else if (output) {
          const why = constantProblem(transform.value, output);
          if (why) problem('error', `${label}: ${why}.`);
        }
        break;
      }
      case 'default': {
        if (value && !isScalar(value)) problem('error', `${label}: valor padrão só para valores simples, não ${describeType(value)}.`);
        else if (transform.value === undefined) problem('error', `${label}: informe o valor padrão.`);
        else if (value) {
          const why = constantProblem(transform.value, value);
          if (why) problem('error', `${label}: ${why}.`);
        }
        break;
      }
      case 'coalesce': {
        const linked = [...inputs.values()];
        const first = linked[0];
        if (first && linked.some((t) => t && describeType(t) !== describeType(first))) {
          problem('error', `${label}: as entradas precisam ser do mesmo tipo (${linked.map(describeType).join(', ')}).`);
        }
        break;
      }
      case 'enumTable': {
        const from = enumOf(value);
        const to = enumOf(output);
        if (value && !from) problem('error', `${label}: a entrada precisa ser um enum, não ${describeType(value)}.`);
        if (!output) problem('error', `${label}: ligue a saída a um campo de enum.`);
        else if (!to) problem('error', `${label}: a saída precisa ir para um enum, não ${describeType(output)}.`);
        if (from && to) {
          const table = transform.table ?? {};
          const targetValues = to.values.map(String);
          const missing = from.values.map(String).filter((v) => !(v in table));
          const invalid = Object.entries(table).filter(([k, v]) => from.values.map(String).includes(k) && !targetValues.includes(v));
          const stale = Object.keys(table).filter((k) => !from.values.map(String).includes(k));
          if (missing.length > 0) problem('error', `${label}: faltam na tabela os valores ${missing.join(', ')} (D42).`);
          if (invalid.length > 0) problem('error', `${label}: ${invalid.map(([k, v]) => `${k} → ${v}`).join(', ')} aponta para valor que não existe no destino.`);
          if (stale.length > 0) problem('warning', `${label}: ${stale.join(', ')} não existe mais na origem e é ignorado.`);
        }
        break;
      }
      case 'code':
        if (!output) problem('error', `${label}: ligue a saída a um campo, que dá o tipo de retorno.`);
        if (!transform.code?.trim()) problem('warning', `${label}: o trecho está vazio; a geração deixa um TODO.`);
        break;
    }
    result.set(transform.id, {
      transform,
      sources,
      inputs,
      ...(output ? { output } : {}),
      effectiveSources: collect(transform.id, 'sources'),
      finalTargets: collect(transform.id, 'targets'),
      problems,
    });
  }
  return result;
}

/** Transformações que dependem delas mesmas (uma saída que volta como entrada). */
export function transformsInCycles(flow: Flow): string[] {
  const ids = new Set(flow.transforms.map((t) => t.id));
  const next = new Map<string, string[]>();
  for (const m of flow.mappings) {
    if (ids.has(m.source.node) && ids.has(m.target.node)) next.set(m.source.node, [...(next.get(m.source.node) ?? []), m.target.node]);
  }
  const reaches = (from: string, to: string, seen = new Set<string>()): boolean =>
    (next.get(from) ?? []).some((n) => n === to || (!seen.has(n) && (seen.add(n), reaches(n, to, seen))));
  return [...ids].filter((id) => reaches(id, id));
}
