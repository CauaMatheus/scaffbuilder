// Compatibilidade entre o tipo de origem e o de destino de uma ligação.
//
// - ok: dá para copiar o valor direto.
// - conversion: precisa de uma transformação (tipo diferente, formato diferente, enum de outra
//   API, que exige tabela de valores pelo D42).
// - object: objeto ou lista inteira; os campos internos serão casados (D8).

import type { ApiModel, TypeRef } from '@scaffbuilder/core';

export type Compatibility = 'ok' | 'conversion' | 'object';

export interface TypedEnd {
  model: ApiModel;
  apiId: string;
  type: TypeRef | undefined;
}

function namedKind(model: ApiModel, name: string) {
  return model.types.find((t) => t.name === name)?.kind;
}

export function compatibility(source: TypedEnd, target: TypedEnd): Compatibility {
  const s = source.type;
  const t = target.type;
  if (!s || !t || s.kind === 'any' || t.kind === 'any') return 'conversion';

  if (s.kind === 'primitive' && t.kind === 'primitive') {
    if (s.type === t.type) return !s.format || !t.format || s.format === t.format ? 'ok' : 'conversion';
    return s.type === 'integer' && t.type === 'number' ? 'ok' : 'conversion';
  }

  if (s.kind === 'named' && t.kind === 'named') {
    if (s.name === t.name && source.apiId === target.apiId) return 'ok';
    const sk = namedKind(source.model, s.name);
    const tk = namedKind(target.model, t.name);
    if (sk === 'enum' || tk === 'enum') return 'conversion';
    return 'object';
  }

  if (s.kind === 'array' && t.kind === 'array') {
    const items = compatibility({ ...source, type: s.items }, { ...target, type: t.items });
    return items === 'ok' ? 'ok' : 'object';
  }

  if (s.kind === 'map' && t.kind === 'map') {
    const values = compatibility({ ...source, type: s.values }, { ...target, type: t.values });
    return values === 'ok' ? 'ok' : 'object';
  }

  return 'conversion';
}

export const COMPATIBILITY_LABELS: Record<Compatibility, string> = {
  ok: 'Compatível',
  conversion: 'Precisa de conversão',
  object: 'Objeto ou lista inteira',
};
