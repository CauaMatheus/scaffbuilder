// Compatibilidade entre o tipo de origem e o de destino de uma ligação (D45).
//
// - ok: o valor é atribuído direto.
// - conversion: tipos diferentes que a própria ligação converte. Umas conversões não perdem nada
//   (número para texto); outras podem falhar com o valor que chegar (texto para número, data,
//   UUID ou enum), e a falha vira erro de quem mandou o dado (D10).
// - transform: a ligação não converte sozinha e precisa de uma transformação: enums com valores
//   diferentes (tabela de valores, D42), objeto para valor simples e valores sem tipo.
// - object: objeto ou lista inteira; os campos internos são casados pelo nome (D8).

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

/** Categoria de um valor simples, que é o que decide o tipo Java (D24). */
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
  // Qualquer valor vira texto; texto vira qualquer valor (lido, e a leitura pode falhar).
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
      // Todos os valores de origem existem no destino: a ligação converte; senão, tabela de valores (D42).
      return sourceEnum.values.every((v) => targetEnum.values.includes(v)) ? 'conversion' : 'transform';
    }
    if (sourceEnum || targetEnum) return 'transform';
    return 'object';
  }
  // Enum para texto sai o valor; texto para enum é lido pelo valor e falha se não for um deles.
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

/** A conversão automática pode falhar com o valor que chegar (texto para número, data, UUID ou enum; número que não cabe)? */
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
  // Estreitamento: decimal para inteiro, int64 para int32.
  return (to === 'int32' && from !== 'int32' && NUMERIC.has(from)) || (to === 'int64' && (from === 'float' || from === 'double' || from === 'decimal'));
}

export const COMPATIBILITY_LABELS: Record<Compatibility, string> = {
  ok: 'Compatível',
  conversion: 'Conversão automática',
  transform: 'Precisa de transformação',
  object: 'Objeto ou lista inteira',
};
