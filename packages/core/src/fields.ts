// Field addressing used by the mappings.
//
// A field is identified by `side:path`:
//
//   req:path.accountId                      request path parameter
//   req:body.data.amount                    request body field
//   res:body.data[].accountId               field of each item of the response's `data` array
//   res:body.tags{}                         values of a map
//   res:body.schedule<ScheduleDaily>.daily  field of a oneOf variant
//   res:header.x-v                          response header
//   ctx:token.scope.consentId               Context node data (D7)
//
// The same addressing is used by the canvas (each field is a handle), by validation and,
// later, by code generation.

import type { ApiModel, ContentModel, NamedType, OperationModel, PropertyModel, TypeRef } from './model.ts';

/** `in` and `out` are the inputs and the output of a transform node (D10). */
export type FieldSide = 'req' | 'res' | 'ctx' | 'in' | 'out';

export interface FieldInfo {
  label: string;
  /** Path without the side: `body.data[].accountId`. */
  path: string;
  type: TypeRef;
  /** Required within the parent (property in `required`, parameter with `required: true`). */
  required: boolean;
}

/** Body formats that v1 maps (D15, D25). */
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

/** `body.data` is an ancestor of `body.data[].id`, not of `body.dataset`. Works for paths and for ids. */
export function isAncestorPath(ancestor: string, path: string): boolean {
  if (!path.startsWith(ancestor) || path.length === ancestor.length) return false;
  return SEPARATORS.has(path[ancestor.length]!);
}

/** Success response used in mapping: the first 2xx (D23). */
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

/** Properties of an object, with those inherited via `allOf` before its own (D18). */
export function objectProperties(model: ApiModel, name: string): PropertyModel[] {
  const type = findType(model, name);
  if (type?.kind !== 'object') return [];
  return [...inheritedProperties(model, type.parents, new Set([type.name])), ...type.properties];
}

/** Children of a field of type `type`, located at path `path`. */
export function childrenOf(model: ApiModel, type: TypeRef, path: string): FieldInfo[] {
  switch (type.kind) {
    case 'array': {
      // The item's fields show up directly under the array: `data` → `data[].accountId`. In a list
      // of simple values (or of lists), the item itself is the field: `ids` → `ids[]`.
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

/** Top-level fields of one side of the operation: parameters and body, or response body and headers. */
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
 * Fields of the Context node (D7): request and token data that come from no API.
 * Scope parameters come from the security of the main API operation (`consent:consentId`).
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
 * Resolves a field, whether or not it is expanded on the canvas. `undefined` when the field does
 * not exist in the operation (for example, after replacing the spec with another version).
 * For the `ctx` side, `operation` is the main API operation.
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
