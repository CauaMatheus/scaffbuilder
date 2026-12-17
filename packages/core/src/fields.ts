// Endereçamento de campos usado pelos mapeamentos.
//
// Um campo é identificado por `lado:caminho`:
//
//   req:path.accountId                      parâmetro de path da requisição
//   req:body.data.amount                    campo do corpo da requisição
//   res:body.data[].accountId               campo de cada item do array `data` da resposta
//   res:body.tags{}                         valores de um mapa
//   res:body.schedule<ScheduleDaily>.daily  campo de uma variante de oneOf
//   res:header.x-v                          header da resposta
//   ctx:token.scope.consentId               dado do nó Contexto (D7)
//
// O mesmo endereçamento é usado pelo canvas (cada campo é uma alça), pela validação e,
// depois, pela geração de código.

import type { ApiModel, ContentModel, NamedType, OperationModel, PropertyModel, TypeRef } from './model.ts';

/** `in` e `out` são as entradas e a saída de um nó de transformação (D10). */
export type FieldSide = 'req' | 'res' | 'ctx' | 'in' | 'out';

export interface FieldInfo {
  label: string;
  /** Caminho sem o lado: `body.data[].accountId`. */
  path: string;
  type: TypeRef;
  /** Obrigatório dentro do pai (propriedade em `required`, parâmetro com `required: true`). */
  required: boolean;
}

/** Formatos de corpo que a v1 mapeia (D15, D25). */
export const MAPPABLE_MEDIA_KINDS: ReadonlySet<string> = new Set(['json', 'jwt']);

const MAX_DEPTH = 16;
const SEPARATORS = new Set(['.', '[', '{', '<']);

export function fieldId(side: FieldSide, path: string): string {
  return `${side}:${path}`;
}

export function splitFieldId(id: string): { side: string; path: string } {
  const index = id.indexOf(':');
  return index < 0 ? { side: '', path: id } : { side: id.slice(0, index), path: id.slice(index + 1) };
}

/** `body.data` é ancestral de `body.data[].id`; não é de `body.dataset`. Vale para caminhos e para ids. */
export function isAncestorPath(ancestor: string, path: string): boolean {
  if (!path.startsWith(ancestor) || path.length === ancestor.length) return false;
  return SEPARATORS.has(path[ancestor.length]!);
}

/** Resposta de sucesso usada no mapeamento: o primeiro 2xx (D23). */
export function successResponse(operation: OperationModel) {
  return operation.responses.find((r) => /^2(\d\d|XX)$/i.test(r.status));
}

export function mappableContent(contents: ContentModel[] | undefined): ContentModel | undefined {
  return contents?.find((c) => MAPPABLE_MEDIA_KINDS.has(c.kind));
}

function findType(model: ApiModel, name: string): NamedType | undefined {
  return model.types.find((t) => t.name === name);
}

function inheritedProperties(model: ApiModel, parents: string[], seen: Set<string>): PropertyModel[] {
  return parents.flatMap((name): PropertyModel[] => {
    if (seen.has(name)) return [];
    seen.add(name);
    const parent = findType(model, name);
    if (parent?.kind !== 'object') return [];
    return [...inheritedProperties(model, parent.parents, seen), ...parent.properties];
  });
}

/** Propriedades de um objeto, com as herdadas via `allOf` antes das próprias (D18). */
export function objectProperties(model: ApiModel, name: string): PropertyModel[] {
  const type = findType(model, name);
  if (type?.kind !== 'object') return [];
  return [...inheritedProperties(model, type.parents, new Set([type.name])), ...type.properties];
}

/** Filhos de um campo do tipo `type`, que está no caminho `path`. */
export function childrenOf(model: ApiModel, type: TypeRef, path: string): FieldInfo[] {
  switch (type.kind) {
    case 'array': {
      // Os campos do item aparecem direto sob o array: `data` → `data[].accountId`. Numa lista de
      // valores simples (ou de listas), o próprio item é o campo: `ids` → `ids[]`.
      const named = type.items.kind === 'named' ? findType(model, type.items.name) : undefined;
      if (named?.kind === 'object' || named?.kind === 'union' || type.items.kind === 'map') {
        return childrenOf(model, type.items, `${path}[]`);
      }
      return [{ label: 'item', path: `${path}[]`, type: type.items, required: true }];
    }
    case 'map':
      return type.values.kind === 'named' ? childrenOf(model, type.values, `${path}{}`) : [];
    case 'named': {
      const named = findType(model, type.name);
      if (named?.kind === 'object') {
        const children: FieldInfo[] = objectProperties(model, named.name).map((p) => ({
          label: p.name,
          path: `${path}.${p.name}`,
          type: p.type,
          required: p.required,
        }));
        if (named.additionalProperties.kind === 'typed') {
          children.push({ label: '{chave}', path: `${path}{}`, type: named.additionalProperties.type, required: false });
        }
        return children;
      }
      if (named?.kind === 'union') {
        const common = named.commonProperties.map((p) => ({
          label: p.name,
          path: `${path}.${p.name}`,
          type: p.type,
          required: p.required,
        }));
        const variants = named.variants.map((variant, i) => {
          const variantName = variant.kind === 'named' ? variant.name : `variante${i + 1}`;
          return { label: `‹${variantName}›`, path: `${path}<${variantName}>`, type: variant, required: false };
        });
        return [...common, ...variants];
      }
      return [];
    }
    default:
      return [];
  }
}

/** Campos de primeiro nível de um lado da operação: parâmetros e corpo, ou corpo e headers da resposta. */
export function fieldRoots(operation: OperationModel, side: 'req' | 'res'): FieldInfo[] {
  if (side === 'req') {
    const roots: FieldInfo[] = operation.parameters.map((p) => ({
      label: p.name,
      path: `${p.in}.${p.name}`,
      type: p.type,
      required: p.required,
    }));
    const content = mappableContent(operation.requestBody?.contents);
    if (content?.type) {
      roots.push({ label: 'corpo', path: 'body', type: content.type, required: operation.requestBody?.required ?? false });
    }
    return roots;
  }
  const response = successResponse(operation);
  const roots: FieldInfo[] = [];
  const content = mappableContent(response?.contents);
  if (content?.type) roots.push({ label: 'corpo', path: 'body', type: content.type, required: true });
  for (const h of response?.headers ?? []) {
    roots.push({ label: h.name, path: `header.${h.name}`, type: h.type, required: h.required });
  }
  return roots;
}

/**
 * Campos do nó Contexto (D7): dados da requisição e do token que não vêm de nenhuma API.
 * Os parâmetros de escopo saem da segurança da operação da principal (`consent:consentId`).
 */
export function contextFields(principal: OperationModel): FieldInfo[] {
  const fields: FieldInfo[] = [
    { label: 'URI da requisição', path: 'request.uri', type: { kind: 'primitive', type: 'string', format: 'uri' }, required: true },
    { label: 'data/hora atual', path: 'now', type: { kind: 'primitive', type: 'string', format: 'date-time' }, required: true },
  ];
  const parameters = new Set<string>();
  for (const requirement of principal.security) {
    for (const scheme of requirement.schemes) {
      for (const scope of scheme.scopes) if (scope.parameter) parameters.add(scope.parameter);
    }
  }
  for (const parameter of [...parameters].sort()) {
    fields.push({
      label: `token: ${parameter}`,
      path: `token.scope.${parameter}`,
      type: { kind: 'primitive', type: 'string' },
      required: true,
    });
  }
  return fields;
}

/**
 * Resolve um campo, esteja ele aberto ou não no canvas. `undefined` quando o campo não existe
 * na operação (por exemplo, depois de trocar a spec por outra versão).
 * Para o lado `ctx`, `operation` é a operação da principal.
 */
export function resolveField(model: ApiModel, operation: OperationModel, id: string): FieldInfo | undefined {
  const { side, path } = splitFieldId(id);
  if (side === 'ctx') return contextFields(operation).find((f) => f.path === path);
  if (side !== 'req' && side !== 'res') return undefined;

  let current = fieldRoots(operation, side).find((r) => r.path === path || isAncestorPath(r.path, path));
  for (let depth = 0; current && current.path !== path; depth++) {
    if (depth > MAX_DEPTH) return undefined;
    current = childrenOf(model, current.type, current.path)
      .filter((c) => c.path === path || isAncestorPath(c.path, path))
      .sort((a, b) => b.path.length - a.path.length)[0];
  }
  return current;
}
