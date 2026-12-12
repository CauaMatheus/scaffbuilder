// Linhas de campos mostradas em cada nó do canvas. O endereçamento dos campos (o id de cada
// linha, que também é o id da alça onde as ligações se prendem) vem do núcleo; aqui ficam só
// as questões de tela: seções, o que está aberto ou fechado e os rótulos.

import {
  childrenOf,
  contextFields,
  isAncestorPath,
  mappableContent,
  splitFieldId,
  successResponse,
  type ApiModel,
  type ContentModel,
  type FieldSide,
  type OperationModel,
  type ParameterLocation,
  type TypeRef,
} from '@scaffbuilder/core';

export type Side = FieldSide;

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

  body(title: string, contents: ContentModel[], required: boolean): void {
    const content = mappableContent(contents);
    if (!content) {
      const formats = contents.map((c) => c.mediaType).join(', ');
      this.section('body', title, `Corpo em ${formats}: formato não suportado na v1.`);
      return;
    }
    if (this.section('body', `${title} · ${content.mediaType}`) && content.type) {
      this.field('corpo', 'body', content.type, required, 1);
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
    builder.body('Corpo', operation.requestBody.contents, operation.requestBody.required);
  }
  return builder.rows;
}

export function responseRows(model: ApiModel, operation: OperationModel, side: Side, toggled: Iterable<string>): FieldRow[] {
  const builder = new RowBuilder(model, side, toggled);
  const response = successResponse(operation);
  if (!response) {
    builder.section('body', 'Resposta', 'A operação não declara resposta 2xx.');
    return builder.rows;
  }
  if (response.contents.length > 0) builder.body(`Resposta ${response.status}`, response.contents, true);
  else builder.section('body', `Resposta ${response.status}`, 'Sem corpo.');
  if (response.headers.length > 0 && builder.section('header', 'Headers da resposta')) {
    for (const h of response.headers) builder.field(h.name, `header.${h.name}`, h.type, h.required, 1);
  }
  return builder.rows;
}

/**
 * Campos de cada item de uma lista, mostrados no nó "Para cada". Os ids são os mesmos do campo no
 * nó de origem (`res:body.data[].accountId`), então uma ligação feita a partir do "Para cada" é
 * guardada como ligação a partir do campo de item.
 */
export function itemRows(model: ApiModel, arrayType: TypeRef, arrayId: string, toggled: Iterable<string>): FieldRow[] {
  const { side, path } = splitFieldId(arrayId);
  const builder = new RowBuilder(model, side as Side, toggled);
  for (const child of childrenOf(model, arrayType, path)) builder.field(child.label, child.path, child.type, child.required, 1);
  return builder.rows;
}

/** Linhas do nó Contexto (D7). */
export function contextRows(principal: OperationModel): FieldRow[] {
  return contextFields(principal).map((field) => ({
    id: `ctx:${field.path}`,
    side: 'ctx',
    path: field.path,
    label: field.label,
    typeLabel: formatType(field.type),
    type: field.type,
    depth: 1,
    required: field.required,
    kind: 'field',
    expandable: false,
    expanded: false,
  }));
}

/**
 * Alça visível mais próxima de um campo. Quando o campo está dentro de algo fechado, a ligação
 * aparece presa ao ancestral visível (e o mapeamento continua apontando para o campo real).
 */
export function visibleHandle(rows: FieldRow[], fieldId: string): { id: string; exact: boolean } | undefined {
  if (rows.some((r) => r.id === fieldId)) return { id: fieldId, exact: true };
  let best: FieldRow | undefined;
  for (const row of rows) {
    if (row.kind !== 'field' || !isAncestorPath(row.id, fieldId)) continue;
    if (!best || row.id.length > best.id.length) best = row;
  }
  if (best) return { id: best.id, exact: false };
  const { side, path } = splitFieldId(fieldId);
  const sectionName = path.split(/[.[{<]/)[0] ?? '';
  const section = rows.find((r) => r.id === `${side}:section:${sectionName}`);
  return section ? { id: section.id, exact: false } : undefined;
}
