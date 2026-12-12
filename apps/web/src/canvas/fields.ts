// Linhas de campos mostradas em cada nó do canvas. Cada linha tem um id estável que também é o
// id da alça (handle) onde as ligações se prendem:
//
//   req:path.accountId              parâmetro de path da requisição
//   req:body.data.amount            campo do corpo da requisição
//   res:body.data[].accountId       campo de cada item do array `data` da resposta
//   res:body.tags{}                 valores de um mapa
//   res:body.schedule<ScheduleDaily>.daily   campo de uma variante de oneOf
//   res:header.x-v                  header da resposta
//
// Seções (Path, Query, Corpo…) também são linhas, sem ligação própria.

import type {
  ApiModel,
  ContentModel,
  NamedType,
  OperationModel,
  ParameterLocation,
  PropertyModel,
  TypeRef,
} from '@scaffbuilder/core';

export type Side = 'req' | 'res' | 'ctx';

export interface FieldRow {
  id: string;
  side: Side;
  /** Caminho sem o prefixo do lado: `body.data[].accountId`. */
  path: string;
  label: string;
  typeLabel: string;
  type?: TypeRef;
  depth: number;
  required: boolean;
  kind: 'section' | 'field';
  expandable: boolean;
  expanded: boolean;
  /** Texto de aviso, como corpo em formato não suportado. */
  note?: string;
}

const MAX_DEPTH = 12;
const LOCATION_TITLES: Record<ParameterLocation, string> = {
  path: 'Path',
  query: 'Query',
  header: 'Headers',
  cookie: 'Cookies',
};
const MAPPABLE_KINDS = new Set(['json', 'jwt']);

export function formatType(type: TypeRef | undefined): string {
  if (!type) return '';
  const nullable = type.nullable ? '?' : '';
  switch (type.kind) {
    case 'primitive':
      return `${type.type}${type.format ? `(${type.format})` : ''}${nullable}`;
    case 'array':
      return `${formatType(type.items)}[]${nullable}`;
    case 'map':
      return `map<${formatType(type.values)}>${nullable}`;
    case 'named':
      return `${type.name}${nullable}`;
    case 'any':
      return `any${nullable}`;
  }
}

function findType(model: ApiModel, name: string): NamedType | undefined {
  return model.types.find((t) => t.name === name);
}

interface Child {
  label: string;
  path: string;
  type: TypeRef;
  required: boolean;
}

/** Filhos de um campo do tipo `type`, que está no caminho `path`. */
export function childrenOf(model: ApiModel, type: TypeRef, path: string): Child[] {
  switch (type.kind) {
    case 'array':
      // Os campos do item aparecem direto sob o array: `data` → `data[].accountId`.
      return type.items.kind === 'array' || type.items.kind === 'primitive' || type.items.kind === 'any'
        ? []
        : childrenOf(model, type.items, `${path}[]`);
    case 'map':
      return type.values.kind === 'named' ? childrenOf(model, type.values, `${path}{}`) : [];
    case 'named': {
      const named = findType(model, type.name);
      if (!named) return [];
      if (named.kind === 'object') {
        const props = [...inheritedProperties(model, named.parents, new Set([named.name])), ...named.properties];
        const children = props.map((p) => ({ label: p.name, path: `${path}.${p.name}`, type: p.type, required: p.required }));
        if (named.additionalProperties.kind === 'typed') {
          children.push({ label: '{chave}', path: `${path}{}`, type: named.additionalProperties.type, required: false });
        }
        return children;
      }
      if (named.kind === 'union') {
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

function inheritedProperties(model: ApiModel, parents: string[], seen: Set<string>): PropertyModel[] {
  return parents.flatMap((name): PropertyModel[] => {
    if (seen.has(name)) return [];
    seen.add(name);
    const parent = findType(model, name);
    if (parent?.kind !== 'object') return [];
    return [...inheritedProperties(model, parent.parents, seen), ...parent.properties];
  });
}

class RowBuilder {
  readonly rows: FieldRow[] = [];
  private readonly model: ApiModel;
  private readonly side: Side;
  private readonly toggled: Set<string>;

  constructor(model: ApiModel, side: Side, toggled: Iterable<string>) {
    this.model = model;
    this.side = side;
    this.toggled = new Set(toggled);
  }

  /** Seções e campos no primeiro nível ficam abertos por padrão; o resto, fechado. */
  private isExpanded(path: string, depth: number, kind: FieldRow['kind']): boolean {
    const byDefault = kind === 'section' || depth <= 1;
    return this.toggled.has(path) ? !byDefault : byDefault;
  }

  section(name: string, title: string, note?: string): boolean {
    const path = `section:${name}`;
    const expanded = this.isExpanded(path, 0, 'section');
    this.rows.push({
      id: `${this.side}:${path}`,
      side: this.side,
      path,
      label: title,
      typeLabel: '',
      depth: 0,
      required: false,
      kind: 'section',
      expandable: note === undefined,
      expanded,
      ...(note ? { note } : {}),
    });
    return expanded;
  }

  field(label: string, path: string, type: TypeRef, required: boolean, depth: number): void {
    const children = depth < MAX_DEPTH ? childrenOf(this.model, type, path) : [];
    const expanded = children.length > 0 && this.isExpanded(path, depth, 'field');
    this.rows.push({
      id: `${this.side}:${path}`,
      side: this.side,
      path,
      label,
      typeLabel: formatType(type),
      type,
      depth,
      required,
      kind: 'field',
      expandable: children.length > 0,
      expanded,
    });
    if (expanded) for (const child of children) this.field(child.label, child.path, child.type, child.required, depth + 1);
  }

  body(title: string, contents: ContentModel[]): void {
    const content = contents.find((c) => MAPPABLE_KINDS.has(c.kind));
    if (!content) {
      const formats = contents.map((c) => c.mediaType).join(', ');
      this.section('body', title, `Corpo em ${formats}: formato não suportado na v1.`);
      return;
    }
    if (this.section('body', `${title} · ${content.mediaType}`) && content.type) {
      this.field('corpo', 'body', content.type, true, 1);
    }
  }
}

export function requestRows(model: ApiModel, operation: OperationModel, side: Side, toggled: Iterable<string>): FieldRow[] {
  const builder = new RowBuilder(model, side, toggled);
  for (const location of ['path', 'query', 'header', 'cookie'] as const) {
    const params = operation.parameters.filter((p) => p.in === location);
    if (params.length === 0) continue;
    if (!builder.section(location, LOCATION_TITLES[location])) continue;
    for (const p of params) builder.field(p.name, `${location}.${p.name}`, p.type, p.required, 1);
  }
  if (operation.requestBody && operation.requestBody.contents.length > 0) {
    builder.body('Corpo', operation.requestBody.contents);
  }
  return builder.rows;
}

/** Resposta de sucesso usada no mapeamento: o primeiro 2xx (D23). */
export function successResponse(operation: OperationModel) {
  return operation.responses.find((r) => /^2(\d\d|XX)$/i.test(r.status));
}

export function responseRows(model: ApiModel, operation: OperationModel, side: Side, toggled: Iterable<string>): FieldRow[] {
  const builder = new RowBuilder(model, side, toggled);
  const response = successResponse(operation);
  if (!response) {
    builder.section('body', 'Resposta', 'A operação não declara resposta 2xx.');
    return builder.rows;
  }
  if (response.contents.length > 0) builder.body(`Resposta ${response.status}`, response.contents);
  else builder.section('body', `Resposta ${response.status}`, 'Sem corpo.');
  if (response.headers.length > 0 && builder.section('header', 'Headers da resposta')) {
    for (const h of response.headers) builder.field(h.name, `header.${h.name}`, h.type, h.required, 1);
  }
  return builder.rows;
}

/** Linhas do nó Contexto (D7): dados da requisição e do token que não vêm de nenhuma API. */
export function contextRows(principal: OperationModel): FieldRow[] {
  const rows: FieldRow[] = [];
  const add = (path: string, label: string, type: TypeRef) =>
    rows.push({
      id: `ctx:${path}`,
      side: 'ctx',
      path,
      label,
      typeLabel: formatType(type),
      type,
      depth: 1,
      required: true,
      kind: 'field',
      expandable: false,
      expanded: false,
    });
  add('request.uri', 'URI da requisição', { kind: 'primitive', type: 'string', format: 'uri' });
  add('now', 'data/hora atual', { kind: 'primitive', type: 'string', format: 'date-time' });
  const parameters = new Set<string>();
  for (const requirement of principal.security) {
    for (const scheme of requirement.schemes) {
      for (const scope of scheme.scopes) if (scope.parameter) parameters.add(scope.parameter);
    }
  }
  for (const parameter of [...parameters].sort()) {
    add(`token.scope.${parameter}`, `token: ${parameter}`, { kind: 'primitive', type: 'string' });
  }
  return rows;
}

/**
 * Alça visível mais próxima de um campo. Quando o campo está dentro de algo fechado, a ligação
 * aparece presa ao ancestral visível (e o mapeamento continua apontando para o campo real).
 */
export function visibleHandle(rows: FieldRow[], fieldId: string): { id: string; exact: boolean } | undefined {
  if (rows.some((r) => r.id === fieldId)) return { id: fieldId, exact: true };
  let best: FieldRow | undefined;
  for (const row of rows) {
    if (row.kind !== 'field' || !isAncestor(row.id, fieldId)) continue;
    if (!best || row.id.length > best.id.length) best = row;
  }
  if (best) return { id: best.id, exact: false };
  const [side, path = ''] = splitId(fieldId);
  const sectionName = path.split(/[.[{<]/)[0] ?? '';
  const section = rows.find((r) => r.id === `${side}:section:${sectionName}`);
  return section ? { id: section.id, exact: false } : undefined;
}

function splitId(id: string): [string, string] {
  const index = id.indexOf(':');
  return [id.slice(0, index), id.slice(index + 1)];
}

export function isAncestor(ancestor: string, id: string): boolean {
  if (!id.startsWith(ancestor) || id.length === ancestor.length) return false;
  return ['.', '[', '{', '<'].includes(id[ancestor.length]!);
}

/**
 * Tipo de um campo, mesmo que ele esteja fechado no canvas. `undefined` quando o campo não
 * existe na operação (por exemplo, depois de trocar a spec por outra versão).
 * Para o lado `ctx`, `operation` é a operação da principal.
 */
export function fieldType(model: ApiModel, operation: OperationModel, fieldId: string): TypeRef | undefined {
  const [side, path] = splitId(fieldId);
  if (side === 'ctx') return contextRows(operation).find((r) => r.id === fieldId)?.type;

  const roots: Array<{ path: string; type: TypeRef }> = [];
  if (side === 'req') {
    for (const p of operation.parameters) roots.push({ path: `${p.in}.${p.name}`, type: p.type });
    const content = operation.requestBody?.contents.find((c) => MAPPABLE_KINDS.has(c.kind));
    if (content?.type) roots.push({ path: 'body', type: content.type });
  } else if (side === 'res') {
    const response = successResponse(operation);
    const content = response?.contents.find((c) => MAPPABLE_KINDS.has(c.kind));
    if (content?.type) roots.push({ path: 'body', type: content.type });
    for (const h of response?.headers ?? []) roots.push({ path: `header.${h.name}`, type: h.type });
  }

  const root = roots.find((r) => r.path === path || isAncestor(r.path, path));
  if (!root) return undefined;
  let type = root.type;
  let current = root.path;
  for (let depth = 0; current !== path; depth++) {
    if (depth > MAX_DEPTH) return undefined;
    const next = childrenOf(model, type, current)
      .filter((c) => c.path === path || isAncestor(c.path, path))
      .sort((a, b) => b.path.length - a.path.length)[0];
    if (!next) return undefined;
    type = next.type;
    current = next.path;
  }
  return type;
}
