// Converte schemas OpenAPI 3.0 em tipos do modelo neutro.
//
// Regras principais:
// - Cada schema é identificado pelo pointer canônico (depois de seguir `$ref`), então o mesmo
//   schema alcançado por caminhos diferentes vira um único tipo.
// - Objetos, enums e uniões viram tipos nomeados. Primitivos, arrays e mapas ficam inline;
//   um componente que é só um primitivo (ex.: `XFapiInteractionId: {type: string}`) é transparente.
// - Nomes de `components/schemas` são reservados antes dos nomes sintéticos, em ordem alfabética.
// - `allOf` de um `$ref` mais partes que só anotam (descrição etc.) é um alias (D25);
//   com propriedades próprias, vira objeto com `parents` (D18).

import type { Diagnostics } from './diagnostics.ts';
import type {
  AdditionalProperties,
  Constraints,
  EnumType,
  Extensions,
  NamedRef,
  NamedType,
  PrimitiveKind,
  PropertyModel,
  TypeRef,
} from './model.ts';
import { NameRegistry, pascalCase, toTypeName } from './naming.ts';
import { child, isObject, unescapeSegment } from './pointer.ts';
import type { Refs } from './refs.ts';

const PRIMITIVES = new Set<string>(['string', 'integer', 'number', 'boolean']);
const COMPONENT_SCHEMA_PREFIX = '#/components/schemas/';

/** Chaves que só anotam um schema, sem mudar sua forma. */
const ANNOTATION_KEYS = new Set([
  'description',
  'title',
  'example',
  'examples',
  'externalDocs',
  'deprecated',
  'readOnly',
  'writeOnly',
  'xml',
  'nullable',
  'type',
]);

export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function extractExtensions(node: Record<string, unknown>): Extensions | undefined {
  const entries = Object.entries(node).filter(([key]) => key.startsWith('x-'));
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

function isAnnotationOnly(node: unknown): boolean {
  if (!isObject(node)) return false;
  if (node.type !== undefined && node.type !== 'object') return false;
  return Object.keys(node).every((key) => ANNOTATION_KEYS.has(key) || key.startsWith('x-'));
}

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function withNullable<T extends TypeRef>(ref: T, nullable: boolean): T {
  return nullable ? { ...ref, nullable: true } : ref;
}

/** `example` do schema, para a documentação gerada (D47). */
export function exampleOf(node: Record<string, unknown>): { example?: unknown } {
  return Object.hasOwn(node, 'example') ? { example: node.example } : {};
}

/** `description` e `example` de um schema que não vira tipo nomeado (D47). */
function docOf(node: Record<string, unknown>): { description?: string; example?: unknown } {
  return { ...(typeof node.description === 'string' ? { description: node.description } : {}), ...exampleOf(node) };
}

function extractConstraints(node: Record<string, unknown>): Constraints | undefined {
  const c: Constraints = {};
  const numberKeys = ['minLength', 'maxLength', 'minimum', 'maximum', 'multipleOf', 'minItems', 'maxItems'] as const;
  for (const key of numberKeys) {
    const value = node[key];
    if (typeof value === 'number') c[key] = value;
  }
  if (typeof node.pattern === 'string') c.pattern = node.pattern;
  if (typeof node.exclusiveMinimum === 'boolean') c.exclusiveMinimum = node.exclusiveMinimum;
  if (typeof node.exclusiveMaximum === 'boolean') c.exclusiveMaximum = node.exclusiveMaximum;
  if (typeof node.uniqueItems === 'boolean') c.uniqueItems = node.uniqueItems;
  if (Object.hasOwn(node, 'default')) c.default = node.default;
  return Object.keys(c).length > 0 ? c : undefined;
}

export class SchemaBuilder {
  private readonly types = new Map<string, NamedType>();
  private readonly kinds = new Map<string, NamedType['kind']>();
  private readonly byPointer = new Map<string, TypeRef>();
  private readonly inProgress = new Set<string>();
  /** Chave em `components/schemas` → nome do tipo. */
  private readonly componentNames = new Map<string, string>();
  readonly names = new NameRegistry();
  private readonly root: Record<string, unknown>;
  private readonly refs: Refs;
  private readonly diagnostics: Diagnostics;

  constructor(root: Record<string, unknown>, refs: Refs, diagnostics: Diagnostics) {
    this.root = root;
    this.refs = refs;
    this.diagnostics = diagnostics;
  }

  /** Monta todos os `components/schemas`, em ordem alfabética, usados ou não. */
  buildComponents(): void {
    const components = isObject(this.root.components) ? this.root.components : {};
    const schemas = isObject(components.schemas) ? components.schemas : {};
    const keys = Object.keys(schemas).sort(compareStrings);
    for (const key of keys) this.componentNames.set(key, this.names.reserve(toTypeName(key)));
    for (const key of keys) this.typeFor(schemas[key], child('#/components/schemas', key), toTypeName(key));
  }

  /** Tipos nomeados, ordenados por nome. */
  namedTypes(): NamedType[] {
    return [...this.types.values()].sort((a, b) => compareStrings(a.name, b.name));
  }

  kindOf(name: string): NamedType['kind'] | undefined {
    return this.kinds.get(name);
  }

  /**
   * Tipo de um schema. `hint` é o nome usado se o schema for inline e precisar de nome
   * (objeto, enum ou união); schemas de `components/schemas` usam o nome do componente.
   */
  typeFor(schema: unknown, pointer: string, hint: string): TypeRef {
    if (isObject(schema) && typeof schema.$ref === 'string') {
      const resolved = this.refs.follow(schema, pointer);
      if (!resolved) return { kind: 'any' };
      return this.typeAt(resolved.value, resolved.pointer, hint);
    }
    return this.typeAt(schema, pointer, hint);
  }

  private typeAt(schema: unknown, pointer: string, hint: string): TypeRef {
    const memo = this.byPointer.get(pointer);
    if (memo) return memo;
    if (!isObject(schema)) return { kind: 'any' };

    if (this.inProgress.has(pointer)) {
      this.diagnostics.error('ref-cycle', 'Schema que referencia a si mesmo sem passar por um objeto.', pointer);
      return { kind: 'any' };
    }
    this.inProgress.add(pointer);
    try {
      const ref = this.classify(schema, pointer, this.nameFor(pointer, hint));
      this.byPointer.set(pointer, ref);
      return ref;
    } finally {
      this.inProgress.delete(pointer);
    }
  }

  private nameFor(pointer: string, hint: string): { name: string; component?: string } {
    if (pointer.startsWith(COMPONENT_SCHEMA_PREFIX)) {
      const rest = pointer.slice(COMPONENT_SCHEMA_PREFIX.length);
      if (!rest.includes('/')) {
        const key = unescapeSegment(rest);
        const name = this.componentNames.get(key);
        if (name) return { name, component: key };
      }
    }
    return { name: toTypeName(hint) };
  }

  /** Reserva o nome e registra o tipo como em construção, para que referências recursivas o encontrem. */
  private declareNamed(pointer: string, naming: { name: string; component?: string }, kind: NamedType['kind']): NamedRef {
    const name = naming.component !== undefined ? naming.name : this.names.reserve(naming.name);
    const ref: NamedRef = { kind: 'named', name };
    this.byPointer.set(pointer, ref);
    this.kinds.set(name, kind);
    if (naming.component !== undefined && naming.component !== name) {
      this.diagnostics.info(
        'type-name-adjusted',
        `O schema "${naming.component}" vira o tipo "${name}".`,
        pointer,
      );
    }
    return ref;
  }

  private base(pointer: string, naming: { name: string; component?: string }, node: Record<string, unknown>) {
    const name = this.byPointer.get(pointer);
    const description = stringOrUndefined(node.description);
    const extensions = extractExtensions(node);
    return {
      name: name?.kind === 'named' ? name.name : naming.name,
      ...(naming.component !== undefined && naming.component !== naming.name ? { originalName: naming.component } : {}),
      origin: pointer,
      synthetic: naming.component === undefined,
      ...(description !== undefined ? { description } : {}),
      ...exampleOf(node),
      ...(extensions !== undefined ? { extensions } : {}),
    };
  }

  private classify(node: Record<string, unknown>, pointer: string, naming: { name: string; component?: string }): TypeRef {
    const nullable = node.nullable === true;
    if (Object.hasOwn(node, 'not')) {
      this.diagnostics.warning('schema-not-unsupported', '`not` não é suportado e foi ignorado.', pointer);
    }

    if (Array.isArray(node.allOf)) return withNullable(this.allOf(node, pointer, naming), nullable);
    if (Array.isArray(node.oneOf) || Array.isArray(node.anyOf)) {
      return withNullable(this.union(node, pointer, naming), nullable);
    }
    if (Array.isArray(node.enum)) return this.enumType(node, pointer, naming);

    const type = node.type;
    if (type === 'array' || (type === undefined && Object.hasOwn(node, 'items'))) {
      const constraints = extractConstraints(node);
      return withNullable(
        {
          kind: 'array',
          items: this.typeFor(node.items ?? {}, child(pointer, 'items'), `${naming.name}Item`),
          ...(constraints ? { constraints } : {}),
          ...docOf(node),
        },
        nullable,
      );
    }
    if (
      type === 'object' ||
      (type === undefined && (Object.hasOwn(node, 'properties') || Object.hasOwn(node, 'additionalProperties')))
    ) {
      return withNullable(this.objectOrMap(node, pointer, naming), nullable);
    }
    if (typeof type === 'string' && PRIMITIVES.has(type)) {
      const constraints = extractConstraints(node);
      const extensions = extractExtensions(node);
      const format = stringOrUndefined(node.format);
      return withNullable(
        {
          kind: 'primitive',
          type: type as PrimitiveKind,
          ...(format !== undefined ? { format } : {}),
          ...(constraints ? { constraints } : {}),
          ...docOf(node),
          ...(extensions ? { extensions } : {}),
        },
        nullable,
      );
    }
    if (type !== undefined) {
      this.diagnostics.warning('schema-type-unknown', `Tipo desconhecido: ${JSON.stringify(type)}.`, pointer);
    }
    return withNullable({ kind: 'any' }, nullable);
  }

  private allOf(node: Record<string, unknown>, pointer: string, naming: { name: string; component?: string }): TypeRef {
    const parts = node.allOf as unknown[];
    const refIndexes = parts.flatMap((part, i) => (isObject(part) && typeof part.$ref === 'string' ? [i] : []));
    const others = parts.filter((_, i) => !refIndexes.includes(i));
    const ownStructure =
      Object.hasOwn(node, 'properties') || Object.hasOwn(node, 'additionalProperties') || Object.hasOwn(node, 'required');

    // Alias: um `$ref` e o resto só anotações (padrão comum nas specs do Open Finance).
    if (refIndexes.length === 1 && others.every(isAnnotationOnly) && !ownStructure) {
      const index = refIndexes[0]!;
      return this.typeFor(parts[index], child(pointer, 'allOf', index), naming.name);
    }

    const ref = this.declareNamed(pointer, naming, 'object');
    const parents: string[] = [];
    const properties: PropertyModel[] = [];
    let additionalProperties: AdditionalProperties = { kind: 'allowed' };

    const mergeInline = (part: Record<string, unknown>, partPointer: string) => {
      if (isObject(part.properties)) properties.push(...this.properties(part, partPointer, ref.name));
      if (part.additionalProperties === false) additionalProperties = { kind: 'forbidden' };
    };

    parts.forEach((part, i) => {
      const partPointer = child(pointer, 'allOf', i);
      if (refIndexes.includes(i)) {
        const target = this.typeFor(part, partPointer, `${ref.name}Parent`);
        if (target.kind === 'named' && this.kinds.get(target.name) === 'object') {
          parents.push(target.name);
        } else {
          this.diagnostics.warning(
            'schema-allof-mixed',
            'Parte do `allOf` que não é um objeto foi ignorada.',
            partPointer,
          );
        }
      } else if (isObject(part) && !Array.isArray(part.allOf) && !Array.isArray(part.oneOf) && !Array.isArray(part.anyOf)) {
        mergeInline(part, partPointer);
      } else if (isObject(part)) {
        const target = this.typeFor(part, partPointer, `${ref.name}Part${i + 1}`);
        if (target.kind === 'named' && this.kinds.get(target.name) === 'object') parents.push(target.name);
        else {
          this.diagnostics.warning('schema-allof-mixed', 'Parte do `allOf` que não é um objeto foi ignorada.', partPointer);
        }
      }
    });
    mergeInline(node, pointer);

    this.types.set(ref.name, {
      kind: 'object',
      ...this.base(pointer, naming, node),
      parents,
      properties: dedupeProperties(properties),
      additionalProperties,
    });
    return ref;
  }

  private union(node: Record<string, unknown>, pointer: string, naming: { name: string; component?: string }): TypeRef {
    const mode = Array.isArray(node.oneOf) ? 'oneOf' : 'anyOf';
    const list = node[mode] as unknown[];
    const ref = this.declareNamed(pointer, naming, 'union');
    const variants = list.map((variant, i) =>
      this.typeFor(variant, child(pointer, mode, i), `${ref.name}Variant${i + 1}`),
    );
    const commonProperties = isObject(node.properties) ? this.properties(node, pointer, ref.name) : [];
    if (commonProperties.length > 0) {
      this.diagnostics.info(
        'schema-oneof-with-properties',
        `Propriedades declaradas ao lado do \`${mode}\` são tratadas como comuns a todas as variantes.`,
        pointer,
      );
    }

    let discriminator: { propertyName: string; mapping?: Record<string, string> } | undefined;
    if (isObject(node.discriminator) && typeof node.discriminator.propertyName === 'string') {
      const mapping = isObject(node.discriminator.mapping)
        ? Object.fromEntries(
            Object.entries(node.discriminator.mapping).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
          )
        : undefined;
      discriminator = { propertyName: node.discriminator.propertyName, ...(mapping ? { mapping } : {}) };
    }

    this.types.set(ref.name, {
      kind: 'union',
      ...this.base(pointer, naming, node),
      mode,
      variants,
      ...(discriminator ? { discriminator } : {}),
      commonProperties,
    });
    return ref;
  }

  private enumType(node: Record<string, unknown>, pointer: string, naming: { name: string; component?: string }): TypeRef {
    const raw = node.enum as unknown[];
    const hasNull = raw.includes(null);
    const values = raw.filter(
      (v): v is string | number | boolean => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean',
    );
    let base: PrimitiveKind;
    if (typeof node.type === 'string' && PRIMITIVES.has(node.type)) base = node.type as PrimitiveKind;
    else if (values.every((v) => typeof v === 'boolean')) base = 'boolean';
    else if (values.every((v) => typeof v === 'number')) base = values.every(Number.isInteger) ? 'integer' : 'number';
    else base = 'string';

    const ref = this.declareNamed(pointer, naming, 'enum');
    const type: EnumType = { kind: 'enum', ...this.base(pointer, naming, node), base, values };
    this.types.set(ref.name, type);
    return withNullable(ref, node.nullable === true || hasNull);
  }

  private objectOrMap(node: Record<string, unknown>, pointer: string, naming: { name: string; component?: string }): TypeRef {
    const hasProperties = isObject(node.properties) && Object.keys(node.properties).length > 0;
    const additional = node.additionalProperties;
    const typedAdditional = isObject(additional) && Object.keys(additional).length > 0;

    if (!hasProperties && additional !== false) {
      const constraints = extractConstraints(node);
      const values: TypeRef = typedAdditional
        ? this.typeFor(additional, child(pointer, 'additionalProperties'), `${naming.name}Value`)
        : { kind: 'any' };
      return { kind: 'map', values, ...(constraints ? { constraints } : {}), ...docOf(node) };
    }

    const ref = this.declareNamed(pointer, naming, 'object');
    const additionalProperties: AdditionalProperties =
      additional === false
        ? { kind: 'forbidden' }
        : typedAdditional
          ? { kind: 'typed', type: this.typeFor(additional, child(pointer, 'additionalProperties'), `${ref.name}Value`) }
          : { kind: 'allowed' };

    this.types.set(ref.name, {
      kind: 'object',
      ...this.base(pointer, naming, node),
      parents: [],
      properties: this.properties(node, pointer, ref.name),
      additionalProperties,
    });
    return ref;
  }

  private properties(node: Record<string, unknown>, pointer: string, ownerName: string): PropertyModel[] {
    if (!isObject(node.properties)) return [];
    const required = new Set(Array.isArray(node.required) ? node.required.filter((r) => typeof r === 'string') : []);
    return Object.entries(node.properties).map(([key, schema]) => {
      const propertyPointer = child(pointer, 'properties', key);
      const type = this.typeFor(schema, propertyPointer, `${ownerName}${pascalCase(key)}`);
      const local: Record<string, unknown> = isObject(schema) && typeof schema.$ref !== 'string' ? schema : {};
      const description = stringOrUndefined(local.description);
      return {
        name: key,
        type,
        required: required.has(key),
        ...(description !== undefined ? { description } : {}),
        ...(local.readOnly === true ? { readOnly: true } : {}),
        ...(local.writeOnly === true ? { writeOnly: true } : {}),
        ...(local.deprecated === true ? { deprecated: true } : {}),
      };
    });
  }
}

/** Se a mesma propriedade aparece em mais de uma parte do `allOf`, vale a última. */
function dedupeProperties(properties: PropertyModel[]): PropertyModel[] {
  const byName = new Map<string, PropertyModel>();
  for (const property of properties) {
    const previous = byName.get(property.name);
    byName.set(property.name, previous ? { ...property, required: property.required || previous.required } : property);
  }
  return [...byName.values()];
}
