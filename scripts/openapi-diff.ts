// Compara a spec da principal com o documento OpenAPI que o Quarkus gera das anotações (D47).
// A comparação é semântica: `$ref` são seguidos, `allOf` é juntado e a ordem de tags, parâmetros
// e propriedades não importa. Diferenças aceitas de propósito estão em `NORMALIZAÇÕES`.

type Node = Record<string, unknown>;

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Diferenças que não contam, cada uma com o motivo. */
export const NORMALIZAÇÕES = [
  '`integer` sem `format` equivale a `int32`: é o tipo que o código gerado aceita (D24).',
  'um schema inline da spec pode virar um schema nomeado no documento gerado (cada DTO é um schema).',
  'descrições são comparadas sem espaços no fim das linhas.',
  'exemplos são comparados pelo valor em texto (`1` equivale a `"1"`).',
  'uma união (`oneOf`/`anyOf`) pode ganhar `type: object`: o gerador só cria a interface quando todas as variantes são objetos (D18).',
  'parâmetros de header `Accept`, `Content-Type` e `Authorization` são ignorados, como manda o OpenAPI 3.0.',
];

/** Headers que o OpenAPI 3.0 manda ignorar quando declarados como parâmetro. */
const IGNORED_HEADERS = new Set(['accept', 'content-type', 'authorization']);

/** JSON com as chaves ordenadas, para comparar objetos sem depender da ordem. */
function stable(value: unknown): string {
  return JSON.stringify(value, (_, v: unknown) =>
    isNode(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v,
  );
}

class Document {
  readonly root: Node;
  constructor(root: Node) {
    this.root = root;
  }

  /** Segue `$ref` locais; devolve o nó e o nome do último componente seguido. */
  follow(value: unknown): { node: Node; ref?: string } {
    let current = value;
    let ref: string | undefined;
    for (let i = 0; i < 20 && isNode(current) && typeof current.$ref === 'string'; i++) {
      const pointer = current.$ref;
      if (!pointer.startsWith('#/')) return { node: {} };
      ref = decodeURIComponent(pointer.split('/').pop()!.replace(/~1/g, '/').replace(/~0/g, '~'));
      current = pointer
        .slice(2)
        .split('/')
        .map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'))
        .reduce<unknown>((acc, key) => (isNode(acc) ? acc[decodeURIComponent(key)] : undefined), this.root);
    }
    return { node: isNode(current) ? current : {}, ...(ref !== undefined ? { ref } : {}) };
  }
}

function text(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const clean = value
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
  return clean.length > 0 ? clean : undefined;
}

function exampleText(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  return typeof value === 'string' ? value : JSON.stringify(value);
}

const SCHEMA_KEYS = [
  'type', 'format', 'pattern', 'minLength', 'maxLength', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum',
  'multipleOf', 'minItems', 'maxItems', 'uniqueItems', 'nullable', 'readOnly', 'writeOnly', 'deprecated',
] as const;

export class OpenApiDiff {
  readonly differences: string[] = [];
  private readonly a: Document;
  private readonly b: Document;

  constructor(original: Node, generated: Node) {
    this.a = new Document(original);
    this.b = new Document(generated);
  }

  private report(where: string, what: string, a: unknown, b: unknown): void {
    const show = (v: unknown) => (v === undefined ? '(ausente)' : JSON.stringify(v));
    this.differences.push(`${where}: ${what}: spec=${show(a)} gerado=${show(b)}`);
  }

  private same(where: string, what: string, a: unknown, b: unknown): void {
    if (stable(a) !== stable(b)) this.report(where, what, a, b);
  }

  run(): string[] {
    const a = this.a.root;
    const b = this.b.root;
    this.same('documento', 'openapi', a.openapi, b.openapi);
    this.info(isNode(a.info) ? a.info : {}, isNode(b.info) ? b.info : {});
    this.same('documento', 'servers', servers(a.servers), servers(b.servers));
    this.same('documento', 'tags', tags(a.tags), tags(b.tags));
    this.securitySchemes();
    this.paths();
    return this.differences;
  }

  private info(a: Node, b: Node): void {
    for (const key of ['title', 'version', 'termsOfService'] as const) this.same('info', key, a[key], b[key]);
    this.same('info', 'description', text(a.description), text(b.description));
    this.same('info', 'contact', a.contact ?? null, b.contact ?? null);
    this.same('info', 'license', a.license ?? null, b.license ?? null);
  }

  private securitySchemes(): void {
    const of = (doc: Document) => {
      const components = isNode(doc.root.components) ? doc.root.components : {};
      return isNode(components.securitySchemes) ? components.securitySchemes : {};
    };
    const a = of(this.a);
    const b = of(this.b);
    this.same('securitySchemes', 'nomes', Object.keys(a).sort(), Object.keys(b).sort());
    for (const name of Object.keys(a)) {
      const sa = this.a.follow(a[name]).node;
      const sb = this.b.follow(b[name]).node;
      const where = `securitySchemes.${name}`;
      for (const key of ['type', 'scheme', 'bearerFormat', 'in', 'name', 'openIdConnectUrl'] as const) this.same(where, key, sa[key], sb[key]);
      this.same(where, 'description', text(sa.description), text(sb.description));
      this.same(where, 'flows', sa.flows ?? null, sb.flows ?? null);
    }
  }

  private paths(): void {
    const a = isNode(this.a.root.paths) ? this.a.root.paths : {};
    const b = isNode(this.b.root.paths) ? this.b.root.paths : {};
    this.same('paths', 'caminhos', Object.keys(a).sort(), Object.keys(b).sort());
    for (const path of Object.keys(a)) {
      if (!isNode(b[path])) continue;
      const pa = this.a.follow(a[path]).node;
      const pb = this.b.follow(b[path]).node;
      const methods = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];
      this.same(path, 'métodos', methods.filter((m) => isNode(pa[m])), methods.filter((m) => isNode(pb[m])));
      for (const method of methods) {
        if (isNode(pa[method]) && isNode(pb[method])) this.operation(`${method.toUpperCase()} ${path}`, pa, pa[method], pb, pb[method]);
      }
    }
  }

  private operation(where: string, pathA: Node, a: Node, pathB: Node, b: Node): void {
    this.same(where, 'operationId', a.operationId, b.operationId);
    this.same(where, 'summary', text(a.summary), text(b.summary));
    this.same(where, 'description', text(a.description), text(b.description));
    this.same(where, 'deprecated', a.deprecated === true, b.deprecated === true);
    this.same(where, 'tags', [...(Array.isArray(a.tags) ? a.tags : [])].sort(), [...(Array.isArray(b.tags) ? b.tags : [])].sort());
    this.same(where, 'security', security(a.security ?? this.a.root.security), security(b.security ?? this.b.root.security));
    this.extensions(where, a, b);

    const pa = this.parameters(pathA, a, this.a);
    const pb = this.parameters(pathB, b, this.b);
    this.same(where, 'parâmetros', [...pa.keys()].sort(), [...pb.keys()].sort());
    for (const [key, parameter] of pa) {
      const other = pb.get(key);
      if (other) this.parameter(`${where} parâmetro ${key}`, parameter, other);
    }

    const ba = a.requestBody === undefined ? undefined : this.a.follow(a.requestBody).node;
    const bb = b.requestBody === undefined ? undefined : this.b.follow(b.requestBody).node;
    this.same(where, 'requestBody', ba !== undefined, bb !== undefined);
    if (ba && bb) {
      this.same(`${where} requestBody`, 'required', ba.required === true, bb.required === true);
      this.same(`${where} requestBody`, 'description', text(ba.description), text(bb.description));
      this.content(`${where} requestBody`, ba.content, bb.content);
    }

    const ra = isNode(a.responses) ? a.responses : {};
    const rb = isNode(b.responses) ? b.responses : {};
    this.same(where, 'respostas', Object.keys(ra).sort(), Object.keys(rb).sort());
    for (const status of Object.keys(ra)) {
      if (rb[status] === undefined) continue;
      const x = this.a.follow(ra[status]);
      const y = this.b.follow(rb[status]);
      const at = `${where} resposta ${status}`;
      this.same(at, 'description', text(x.node.description), text(y.node.description));
      this.headers(at, x.node.headers, y.node.headers);
      this.content(at, x.node.content, y.node.content);
    }
  }

  private parameters(path: Node, operation: Node, doc: Document): Map<string, Node> {
    const map = new Map<string, Node>();
    for (const list of [path.parameters, operation.parameters]) {
      if (!Array.isArray(list)) continue;
      for (const raw of list) {
        const node = doc.follow(raw).node;
        const location = String(node.in);
        const name = location === 'header' ? String(node.name).toLowerCase() : String(node.name);
        if (location === 'header' && IGNORED_HEADERS.has(name)) continue;
        map.set(`${location}:${name}`, node);
      }
    }
    return map;
  }

  private parameter(where: string, a: Node, b: Node): void {
    this.same(where, 'required', a.required === true || a.in === 'path', b.required === true || b.in === 'path');
    this.same(where, 'description', text(a.description), text(b.description));
    this.same(where, 'deprecated', a.deprecated === true, b.deprecated === true);
    this.same(where, 'example', exampleText(a.example), exampleText(b.example));
    this.same(where, 'style', a.style, b.style);
    this.same(where, 'explode', a.explode, b.explode);
    this.extensions(where, a, b);
    this.schema(`${where} schema`, a.schema, b.schema, new Set());
  }

  private headers(where: string, a: unknown, b: unknown): void {
    const na = new Map(Object.entries(isNode(a) ? a : {}).map(([k, v]) => [k.toLowerCase(), v]));
    const nb = new Map(Object.entries(isNode(b) ? b : {}).map(([k, v]) => [k.toLowerCase(), v]));
    this.same(where, 'headers', [...na.keys()].sort(), [...nb.keys()].sort());
    for (const [name, raw] of na) {
      if (!nb.has(name)) continue;
      const x = this.a.follow(raw).node;
      const y = this.b.follow(nb.get(name)).node;
      const at = `${where} header ${name}`;
      this.same(at, 'required', x.required === true, y.required === true);
      this.same(at, 'description', text(x.description), text(y.description));
      this.same(at, 'example', exampleText(x.example), exampleText(y.example));
      this.schema(`${at} schema`, x.schema, y.schema, new Set());
    }
  }

  private content(where: string, a: unknown, b: unknown): void {
    const ca = isNode(a) ? a : {};
    const cb = isNode(b) ? b : {};
    this.same(where, 'media types', Object.keys(ca).sort(), Object.keys(cb).sort());
    for (const media of Object.keys(ca)) {
      const x = ca[media];
      const y = cb[media];
      if (!isNode(x) || !isNode(y)) continue;
      this.schema(`${where} ${media}`, x.schema, y.schema, new Set());
    }
  }

  private extensions(where: string, a: Node, b: Node): void {
    const pick = (n: Node) => Object.fromEntries(Object.entries(n).filter(([k]) => k.startsWith('x-')).sort(([x], [y]) => x.localeCompare(y)));
    this.same(where, 'extensões', pick(a), pick(b));
  }

  /** Compara dois schemas; `seen` evita repetir (e entrar em ciclo) pares de schemas nomeados. */
  private schema(where: string, rawA: unknown, rawB: unknown, seen: Set<string>): void {
    if (rawA === undefined && rawB === undefined) return;
    const x = this.a.follow(rawA);
    const y = this.b.follow(rawB);
    if (x.ref !== undefined && y.ref !== undefined) {
      if (x.ref !== y.ref) this.report(where, 'nome do schema', x.ref, y.ref);
      const pair = `${x.ref}→${y.ref}`;
      if (seen.has(pair)) return;
      seen.add(pair);
    }
    const a = flatten(this.a, x.node);
    const b = flatten(this.b, y.node);
    const at = x.ref ?? y.ref ? `${where} (${x.ref ?? y.ref})` : where;

    const union = Array.isArray(a.oneOf) || Array.isArray(a.anyOf);
    const typeA = a.type ?? (isNode(a.properties) || union ? 'object' : undefined);
    const typeB = b.type ?? (isNode(b.properties) || union ? 'object' : undefined);
    for (const key of SCHEMA_KEYS) {
      let va = key === 'type' ? typeA : a[key];
      let vb = key === 'type' ? typeB : b[key];
      if (key === 'format' && typeA === 'integer' && va === undefined && vb === 'int32') vb = undefined;
      if (typeof va === 'boolean' && va === false && vb === undefined) va = undefined;
      if (typeof vb === 'boolean' && vb === false && va === undefined) vb = undefined;
      this.same(at, key, va, vb);
    }
    this.same(at, 'description', text(a.description), text(b.description));
    this.same(at, 'example', exampleText(a.example), exampleText(b.example));
    this.same(at, 'default', a.default, b.default);
    this.same(at, 'enum', a.enum, b.enum);
    this.extensions(at, a, b);
    this.same(at, 'required', [...(Array.isArray(a.required) ? a.required : [])].sort(), [...(Array.isArray(b.required) ? b.required : [])].sort());

    const pa = isNode(a.properties) ? a.properties : {};
    const pb = isNode(b.properties) ? b.properties : {};
    this.same(at, 'propriedades', Object.keys(pa).sort(), Object.keys(pb).sort());
    for (const name of Object.keys(pa)) if (pb[name] !== undefined) this.schema(`${at}.${name}`, pa[name], pb[name], seen);

    if (a.items !== undefined || b.items !== undefined) this.schema(`${at}[]`, a.items, b.items, seen);
    const ap = (n: Node) => (n.additionalProperties === undefined ? true : n.additionalProperties);
    if (typeof ap(a) === 'boolean' || typeof ap(b) === 'boolean') this.same(at, 'additionalProperties', ap(a), ap(b));
    else this.schema(`${at}{}`, a.additionalProperties, b.additionalProperties, seen);

    for (const key of ['oneOf', 'anyOf'] as const) {
      const la = Array.isArray(a[key]) ? (a[key] as unknown[]) : [];
      const lb = Array.isArray(b[key]) ? (b[key] as unknown[]) : [];
      this.same(at, `${key} (quantidade)`, la.length, lb.length);
      la.forEach((item, i) => this.schema(`${at} ${key}[${i}]`, item, lb[i], seen));
    }
    const da = isNode(a.discriminator) ? a.discriminator : undefined;
    const db = isNode(b.discriminator) ? b.discriminator : undefined;
    if (da || db) {
      this.same(at, 'discriminator.propertyName', da?.propertyName, db?.propertyName);
      const mapping = (d: Node | undefined) =>
        Object.fromEntries(Object.entries(isNode(d?.mapping) ? d.mapping : {}).map(([k, v]) => [k, String(v).split('/').pop()]));
      this.same(at, 'discriminator.mapping', mapping(da), mapping(db));
    }
  }
}

/** Junta as partes de um `allOf` num só schema (propriedades, `required` e o resto das chaves). */
function flatten(doc: Document, node: Node, depth = 0): Node {
  if (!Array.isArray(node.allOf) || depth > 10) return node;
  const merged: Node = { ...node };
  delete merged.allOf;
  const properties: Node = {};
  const required = new Set<string>();
  for (const part of [...(node.allOf as unknown[]), { ...node, allOf: undefined }]) {
    const resolved = flatten(doc, doc.follow(part).node, depth + 1);
    for (const [key, value] of Object.entries(resolved)) {
      if (key === 'properties' && isNode(value)) Object.assign(properties, value);
      else if (key === 'required' && Array.isArray(value)) value.forEach((r) => required.add(String(r)));
      else if (key !== 'allOf' && value !== undefined && merged[key] === undefined) merged[key] = value;
    }
  }
  if (Object.keys(properties).length > 0) merged.properties = properties;
  if (required.size > 0) merged.required = [...required];
  if (merged.type === undefined && Object.keys(properties).length > 0) merged.type = 'object';
  return merged;
}

function servers(value: unknown): unknown {
  return (Array.isArray(value) ? value : []).map((s: Node) => ({ url: s.url, description: text(s.description) ?? null }));
}

function tags(value: unknown): unknown {
  return (Array.isArray(value) ? value : [])
    .map((t: Node) => ({ name: t.name, description: text(t.description) ?? null }))
    .sort((x, y) => String(x.name).localeCompare(String(y.name)));
}

function security(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value
    .map((requirement: Node) =>
      JSON.stringify(
        Object.keys(requirement)
          .sort()
          .map((k) => [k, [...((requirement[k] as string[]) ?? [])].sort()]),
      ),
    )
    .sort();
}
