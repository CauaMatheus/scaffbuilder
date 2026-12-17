// Readable summary of a model, used in the snapshots. Shows what matters to review a change in
// the parser (operations, types, security and diagnostics) without the whole JSON.

import type {
  ApiModel,
  ContentModel,
  Diagnostic,
  NamedType,
  OperationModel,
  PropertyModel,
  SecurityRequirementModel,
  SecuritySchemeModel,
  TypeRef,
} from '../src/index.ts';

export function formatType(type: TypeRef): string {
  const suffix = type.nullable ? '|null' : '';
  switch (type.kind) {
    case 'primitive':
      return `${type.type}${type.format ? `(${type.format})` : ''}${suffix}`;
    case 'array':
      return `${formatType(type.items)}[]${suffix}`;
    case 'map':
      return `map<${formatType(type.values)}>${suffix}`;
    case 'named':
      return `${type.name}${suffix}`;
    case 'any':
      return `any${suffix}`;
  }
}

function formatProperty(p: PropertyModel): string {
  const flags = [p.readOnly ? 'readOnly' : '', p.writeOnly ? 'writeOnly' : ''].filter(Boolean).join(' ');
  return `${p.name}${p.required ? '!' : ''}: ${formatType(p.type)}${flags ? ` (${flags})` : ''}`;
}

function formatNamedType(t: NamedType): string {
  const origin = t.synthetic ? ` <- ${t.origin}` : '';
  switch (t.kind) {
    case 'object': {
      const parents = t.parents.length > 0 ? ` extends ${t.parents.join(', ')}` : '';
      const additional =
        t.additionalProperties.kind === 'typed'
          ? `, ...: ${formatType(t.additionalProperties.type)}`
          : t.additionalProperties.kind === 'forbidden'
            ? ' (closed)'
            : '';
      return `object ${t.name}${parents} { ${t.properties.map(formatProperty).join(', ')}${additional} }${origin}`;
    }
    case 'enum':
      return `enum ${t.name} ${t.base} [${t.values.join(', ')}]${origin}`;
    case 'union': {
      const discriminator = t.discriminator ? ` by ${t.discriminator.propertyName}` : '';
      const common = t.commonProperties.length > 0 ? ` common { ${t.commonProperties.map(formatProperty).join(', ')} }` : '';
      return `${t.mode} ${t.name}${discriminator} = ${t.variants.map(formatType).join(' | ')}${common}${origin}`;
    }
  }
}

function formatScheme(s: SecuritySchemeModel): string {
  switch (s.type) {
    case 'apiKey':
      return `${s.name}: apiKey in ${s.in} "${s.parameterName}"`;
    case 'http':
      return `${s.name}: http ${s.scheme}${s.bearerFormat ? ` (${s.bearerFormat})` : ''}`;
    case 'oauth2':
      return `${s.name}: oauth2 ${s.flows.map((f) => `${f.flow}[${f.scopes.map((x) => x.name).join(', ')}]`).join(' ')}`;
    case 'openIdConnect':
      return `${s.name}: openIdConnect`;
  }
}

function formatRequirement(r: SecurityRequirementModel): string {
  if (r.schemes.length === 0) return '(anonymous)';
  return r.schemes
    .map((s) => {
      const scopes = s.scopes.map((x) => (x.parameter ? `${x.base}:{${x.parameter}}` : x.raw));
      return scopes.length > 0 ? `${s.scheme}(${scopes.join(', ')})` : s.scheme;
    })
    .join(' + ');
}

function formatContents(contents: ContentModel[]): string {
  if (contents.length === 0) return '(no body)';
  return contents.map((c) => `${c.mediaType}[${c.kind}] ${c.type ? formatType(c.type) : '(no schema)'}`).join('; ');
}

function formatOperation(op: OperationModel): string[] {
  const lines = [`${op.method.toUpperCase()} ${op.path} ${op.operationId}${op.operationIdGenerated ? ' (generated)' : ''}${op.tags.length > 0 ? ` [${op.tags.join(', ')}]` : ''}`];
  const security = op.security.length > 0 ? op.security.map(formatRequirement).join(' OR ') : '(none)';
  lines.push(`  security (${op.securitySource}): ${security}`);
  for (const p of op.parameters) {
    lines.push(`  param ${p.in} ${p.name}${p.required ? '!' : ''}: ${formatType(p.type)}`);
  }
  if (op.requestBody) {
    lines.push(`  body${op.requestBody.required ? '!' : ''}: ${formatContents(op.requestBody.contents)}`);
  }
  // Identical responses are grouped: in the Open Finance specs, a dozen error statuses share the same body.
  const groups = new Map<string, string[]>();
  for (const r of op.responses) {
    const headers = r.headers.map((h) => `${h.name}${h.required ? '!' : ''}: ${formatType(h.type)}`).join(', ');
    const key = `${formatContents(r.contents)}${headers ? ` headers{${headers}}` : ''}`;
    groups.set(key, [...(groups.get(key) ?? []), r.status]);
  }
  for (const [key, statuses] of groups) lines.push(`  ${statuses.join(',')} -> ${key}`);
  return lines;
}

function formatDiagnostic(d: Diagnostic): string {
  return `${d.severity} ${d.code} ${d.pointer}: ${d.message}`;
}

export function summarize(model: ApiModel | undefined, diagnostics: Diagnostic[]): string {
  const lines: string[] = [];
  if (model) {
    lines.push(`${model.info.title} ${model.info.version} (openapi ${model.openapiVersion})`);
    if (model.servers.length > 0) lines.push(`servers: ${model.servers.map((s) => s.url).join(', ')}`);
    if (model.tags.length > 0) lines.push(`tags: ${model.tags.map((t) => t.name).join(', ')}`);
    lines.push('', `security schemes (${model.securitySchemes.length}):`);
    for (const s of model.securitySchemes) lines.push(`  ${formatScheme(s)}`);
    lines.push('', `operations (${model.operations.length}):`);
    for (const op of model.operations) lines.push(...formatOperation(op).map((l) => `  ${l}`));
    lines.push('', `types (${model.types.length}):`);
    for (const t of model.types) lines.push(`  ${formatNamedType(t)}`);
  }
  lines.push('', `diagnostics (${diagnostics.length}):`);
  for (const d of diagnostics) lines.push(`  ${formatDiagnostic(d)}`);
  return `${lines.join('\n')}\n`;
}
