// Compatibility between the source and target types of a link (D45).
//
// - ok: the value is assigned directly.
// - conversion: different types that the link itself converts. Some conversions lose nothing
//   (number to text); others may fail with whatever value arrives (text to number, date,
//   UUID or enum), and the failure becomes an error of whoever sent the data (D10).
// - transform: the link does not convert on its own and needs a transform: enums with different
//   values (value table, D42), object to simple value, and untyped values.
// - object: a whole object or list; the inner fields are matched by name (D8).

import type { ApiModel, EnumType, TypeRef } from './model.ts';

export type Compatibility = 'ok' | 'conversion' | 'transform' | 'object';

export interface TypedEnd {
  model: ApiModel;
  apiId: string;
  type: TypeRef | undefined;
}

function named(model: ApiModel, name: string) {
  return model.types.find((t) => t.name === name);
}

const PARSED_FORMATS = new Set(['date', 'date-time', 'uuid']);

/** Category of a simple value, which is what decides the Java type (D24). */
function category(type: TypeRef & { kind: 'primitive' }): string {
  switch (type.type) {
    case 'string':
      return PARSED_FORMATS.has(type.format ?? '') ? type.format! : 'text';
    case 'integer':
      return type.format === 'int64' ? 'int64' : 'int32';
    case 'number':
      return type.format === 'float' || type.format === 'double' ? type.format : 'decimal';
    case 'boolean':
      return 'boolean';
  }
}

const NUMERIC = new Set(['int32', 'int64', 'float', 'double', 'decimal']);

function primitiveCompatibility(s: TypeRef & { kind: 'primitive' }, t: TypeRef & { kind: 'primitive' }): Compatibility {
  const from = category(s);
  const to = category(t);
  if (from === to) return 'ok';
  // Any value becomes text; text becomes any value (parsed, and parsing may fail).
  if (from === 'text' || to === 'text') return 'conversion';
  if (NUMERIC.has(from) && NUMERIC.has(to)) return 'conversion';
  return from === 'date-time' && to === 'date' ? 'conversion' : 'transform';
}

export function compatibility(source: TypedEnd, target: TypedEnd): Compatibility {
  const s = source.type;
  const t = target.type;
  if (!s || !t || s.kind === 'any' || t.kind === 'any') return 'transform';

  if (s.kind === 'primitive' && t.kind === 'primitive') return primitiveCompatibility(s, t);

  const sourceType = s.kind === 'named' ? named(source.model, s.name) : undefined;
  const targetType = t.kind === 'named' ? named(target.model, t.name) : undefined;
  const sourceEnum = sourceType?.kind === 'enum' ? (sourceType as EnumType) : undefined;
  const targetEnum = targetType?.kind === 'enum' ? (targetType as EnumType) : undefined;

  if (s.kind === 'named' && t.kind === 'named') {
    if (s.name === t.name && source.apiId === target.apiId) return 'ok';
    if (sourceEnum && targetEnum) {
      // Every source value exists in the target: the link converts; otherwise, value table (D42).
      return sourceEnum.values.every((v) => targetEnum.values.includes(v)) ? 'conversion' : 'transform';
    }
    if (sourceEnum || targetEnum) return 'transform';
    return 'object';
  }
  // Enum to text yields the value; text to enum is parsed by value and fails if none matches.
  if (sourceEnum && t.kind === 'primitive') return category(t) === 'text' ? 'conversion' : 'transform';
  if (targetEnum && s.kind === 'primitive') return category(s) === 'text' && targetEnum.base === 'string' ? 'conversion' : 'transform';

  if (s.kind === 'array' && t.kind === 'array') {
    const items = compatibility({ ...source, type: s.items }, { ...target, type: t.items });
    return items === 'ok' ? 'ok' : items === 'transform' ? 'transform' : 'object';
  }

  if (s.kind === 'map' && t.kind === 'map') {
    const values = compatibility({ ...source, type: s.values }, { ...target, type: t.values });
    return values === 'ok' ? 'ok' : values === 'transform' ? 'transform' : 'object';
  }

  return 'transform';
}

/** Can the automatic conversion fail with whatever value arrives (text to number, date, UUID or enum; number that does not fit)? */
export function conversionMayFail(source: TypedEnd, target: TypedEnd): boolean {
  const s = source.type;
  const t = target.type;
  if (!s || !t) return false;
  if (s.kind === 'array' && t.kind === 'array') return conversionMayFail({ ...source, type: s.items }, { ...target, type: t.items });
  if (s.kind !== 'primitive') return false;
  const from = category(s);
  if (t.kind === 'named') return from === 'text';
  if (t.kind !== 'primitive') return false;
  const to = category(t);
  if (from === 'text') return to !== 'text';
  // Narrowing: decimal to integer, int64 to int32.
  return (to === 'int32' && from !== 'int32' && NUMERIC.has(from)) || (to === 'int64' && (from === 'float' || from === 'double' || from === 'decimal'));
}

export const COMPATIBILITY_LABELS: Record<Compatibility, string> = {
  ok: 'Compatível',
  conversion: 'Conversão automática',
  transform: 'Precisa de transformação',
  object: 'Objeto ou lista inteira',
};
