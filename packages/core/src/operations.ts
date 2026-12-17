// Operations: parameters, body, responses and the effective security of each one.

import type { Diagnostics } from './diagnostics.ts';
import type {
  ContentModel,
  HeaderModel,
  HttpMethod,
  MediaKind,
  OperationModel,
  ParameterLocation,
  ParameterModel,
  RequestBodyModel,
  ResponseModel,
  SecuritySchemeModel,
} from './model.ts';
import { camelCase, NameRegistry, pascalCase, toTypeName } from './naming.ts';
import { child, isObject, unescapeSegment } from './pointer.ts';
import type { Refs } from './refs.ts';
import { exampleOf, extractExtensions, type SchemaBuilder } from './schemas.ts';
import { buildRequirements } from './security.ts';

const METHODS = new Set<string>(['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace']);
const LOCATIONS = new Set<string>(['path', 'query', 'header', 'cookie']);
/** The spec says to ignore header parameters with these names (OpenAPI 3.0, Parameter Object). */
const RESERVED_HEADERS = new Set(['accept', 'content-type', 'authorization']);

interface Context {
  root: Record<string, unknown>;
  refs: Refs;
  schemas: SchemaBuilder;
  diagnostics: Diagnostics;
  securitySchemes: Map<string, SecuritySchemeModel>;
}

/** Component name when the pointer is the root of `#/components/<section>/<name>`. */
function componentKey(pointer: string, section: string): string | undefined {
  const prefix = `#/components/${section}/`;
  if (!pointer.startsWith(prefix)) return undefined;
  const rest = pointer.slice(prefix.length);
  return rest.includes('/') ? undefined : unescapeSegment(rest);
}

function optionalString(key: string, value: unknown): Record<string, string> {
  return typeof value === 'string' ? { [key]: value } : {};
}

export function normalizeMediaType(raw: string): { mediaType: string; kind: MediaKind } {
  const mediaType = (raw.split(';')[0] ?? '').trim().toLowerCase();
  return { mediaType, kind: classifyMedia(mediaType) };
}

export function classifyMedia(mediaType: string): MediaKind {
  if (mediaType === 'application/json' || mediaType === 'text/json' || mediaType.endsWith('+json')) return 'json';
  if (mediaType === 'application/jwt' || mediaType === 'application/jose' || mediaType.endsWith('+jwt')) return 'jwt';
  if (mediaType === 'application/xml' || mediaType === 'text/xml' || mediaType.endsWith('+xml')) return 'xml';
  if (mediaType === 'application/x-www-form-urlencoded') return 'form';
  if (mediaType.startsWith('multipart/')) return 'multipart';
  if (mediaType.startsWith('text/')) return 'text';
  if (
    mediaType === 'application/octet-stream' ||
    mediaType === 'application/pdf' ||
    /^(image|audio|video)\//.test(mediaType)
  ) {
    return 'binary';
  }
  return 'other';
}

export function buildOperations(ctx: Context): OperationModel[] {
  const paths = isObject(ctx.root.paths) ? ctx.root.paths : {};
  const operationIds = new NameRegistry();
  const operations: OperationModel[] = [];

  for (const [path, rawItem] of Object.entries(paths)) {
    const itemPointer = child('#/paths', path);
    const item = ctx.refs.follow(rawItem, itemPointer);
    if (!item || !isObject(item.value)) continue;

    for (const [method, rawOperation] of Object.entries(item.value)) {
      if (!METHODS.has(method) || !isObject(rawOperation)) continue;
      const operationPointer = child(item.pointer, method);
      operations.push(
        buildOperation(ctx, operationIds, {
          path,
          method: method as HttpMethod,
          node: rawOperation,
          pointer: operationPointer,
          pathItem: item.value,
          pathItemPointer: item.pointer,
        }),
      );
    }
  }
  return operations;
}

interface OperationInput {
  path: string;
  method: HttpMethod;
  node: Record<string, unknown>;
  pointer: string;
  pathItem: Record<string, unknown>;
  pathItemPointer: string;
}

function buildOperation(ctx: Context, operationIds: NameRegistry, input: OperationInput): OperationModel {
  const { node, pointer } = input;

  let operationId: string;
  let operationIdGenerated = false;
  if (typeof node.operationId === 'string' && node.operationId.trim().length > 0) {
    operationId = node.operationId.trim();
  } else {
    operationId = camelCase(`${input.method} ${input.path.replace(/[{}]/g, '')}`);
    operationIdGenerated = true;
    ctx.diagnostics.warning(
      'operation-id-missing',
      `Operação sem operationId; usando "${operationId}".`,
      pointer,
    );
  }
  if (operationIds.has(operationId)) {
    const original = operationId;
    operationId = operationIds.reserve(operationId);
    ctx.diagnostics.error(
      'operation-id-duplicate',
      `operationId "${original}" repetido; esta operação passa a se chamar "${operationId}".`,
      pointer,
    );
  } else {
    operationIds.reserve(operationId);
  }

  const hint = toTypeName(operationId);
  const parameters = buildParameters(ctx, input, hint);
  const requestBody = buildRequestBody(ctx, node.requestBody, child(pointer, 'requestBody'), hint);
  const responses = buildResponses(ctx, node.responses, child(pointer, 'responses'), hint);

  const ownSecurity = Object.hasOwn(node, 'security');
  const securitySource = ownSecurity ? 'operation' : Object.hasOwn(ctx.root, 'security') ? 'global' : 'none';
  const security = buildRequirements(
    ownSecurity ? node.security : ctx.root.security,
    ownSecurity ? child(pointer, 'security') : '#/security',
    ctx.securitySchemes,
    ctx.diagnostics,
  );

  const extensions = extractExtensions(node);
  return {
    operationId,
    ...(operationIdGenerated ? { operationIdGenerated } : {}),
    method: input.method,
    path: input.path,
    tags: Array.isArray(node.tags) ? node.tags.filter((t): t is string => typeof t === 'string') : [],
    ...optionalString('summary', node.summary),
    ...optionalString('description', node.description),
    ...(node.deprecated === true ? { deprecated: true } : {}),
    parameters,
    ...(requestBody ? { requestBody } : {}),
    responses,
    security,
    securitySource,
    origin: pointer,
    ...(extensions ? { extensions } : {}),
  };
}

function buildParameters(ctx: Context, input: OperationInput, hint: string): ParameterModel[] {
  const merged: ParameterModel[] = [];
  const keyOf = (p: ParameterModel) => `${p.in}:${p.in === 'header' ? p.name.toLowerCase() : p.name}`;

  const lists: Array<[unknown, string]> = [
    [input.pathItem.parameters, child(input.pathItemPointer, 'parameters')],
    [input.node.parameters, child(input.pointer, 'parameters')],
  ];
  for (const [list, listPointer] of lists) {
    if (!Array.isArray(list)) continue;
    list.forEach((raw, i) => {
      const parameter = buildParameter(ctx, raw, child(listPointer, i), hint);
      if (!parameter) return;
      const index = merged.findIndex((p) => keyOf(p) === keyOf(parameter));
      if (index >= 0) merged[index] = parameter;
      else merged.push(parameter);
    });
  }

  const templateNames = [...input.path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]!);
  for (const name of templateNames) {
    if (!merged.some((p) => p.in === 'path' && p.name === name)) {
      ctx.diagnostics.error(
        'path-parameter-undeclared',
        `O path usa {${name}}, mas a operação não declara esse parâmetro.`,
        input.pointer,
      );
      merged.push({ name, in: 'path', required: true, type: { kind: 'primitive', type: 'string' }, origin: input.pointer });
    }
  }
  for (const parameter of merged) {
    if (parameter.in === 'path' && !templateNames.includes(parameter.name)) {
      ctx.diagnostics.warning(
        'path-parameter-not-in-path',
        `Parâmetro de path "${parameter.name}" não aparece em "${input.path}".`,
        parameter.origin,
      );
    }
  }
  return merged;
}

function buildParameter(ctx: Context, raw: unknown, pointer: string, operationHint: string): ParameterModel | undefined {
  const resolved = ctx.refs.follow(raw, pointer);
  if (!resolved || !isObject(resolved.value)) return undefined;
  const node = resolved.value;
  if (typeof node.name !== 'string' || typeof node.in !== 'string' || !LOCATIONS.has(node.in)) {
    ctx.diagnostics.error('parameter-invalid', 'Parâmetro sem `name` ou com `in` inválido.', resolved.pointer);
    return undefined;
  }
  const location = node.in as ParameterLocation;
  if (location === 'header' && RESERVED_HEADERS.has(node.name.toLowerCase())) {
    ctx.diagnostics.info(
      'parameter-header-reserved',
      `Header "${node.name}" declarado como parâmetro é ignorado, como manda a spec OpenAPI; autenticação vem dos esquemas de segurança.`,
      resolved.pointer,
    );
    return undefined;
  }

  let schema: unknown = node.schema;
  let schemaPointer = child(resolved.pointer, 'schema');
  if (schema === undefined && isObject(node.content)) {
    const first = Object.entries(node.content)[0];
    if (first && isObject(first[1])) {
      schema = first[1].schema;
      schemaPointer = child(resolved.pointer, 'content', first[0], 'schema');
    }
  }
  const component = componentKey(resolved.pointer, 'parameters');
  const typeHint = component !== undefined ? toTypeName(component) : `${operationHint}${pascalCase(node.name)}`;
  const type = ctx.schemas.typeFor(schema ?? {}, schemaPointer, typeHint);

  let required = node.required === true;
  if (location === 'path' && !required) {
    ctx.diagnostics.warning(
      'path-parameter-not-required',
      `Parâmetro de path "${node.name}" deveria ter required: true; tratado como obrigatório.`,
      resolved.pointer,
    );
    required = true;
  }

  const extensions = extractExtensions(node);
  return {
    name: node.name,
    in: location,
    required,
    type,
    ...optionalString('description', node.description),
    ...(node.deprecated === true ? { deprecated: true } : {}),
    ...optionalString('style', node.style),
    ...(typeof node.explode === 'boolean' ? { explode: node.explode } : {}),
    ...exampleOf(node),
    ...(component !== undefined ? { component } : {}),
    origin: resolved.pointer,
    ...(extensions ? { extensions } : {}),
  };
}

function buildContents(ctx: Context, content: unknown, pointer: string, hint: string): ContentModel[] {
  if (!isObject(content)) return [];
  const entries = Object.entries(content);
  return entries.map(([rawMediaType, media]) => {
    const { mediaType, kind } = normalizeMediaType(rawMediaType);
    const typeHint = entries.length === 1 || kind === 'json' ? hint : `${hint}${pascalCase(kind)}`;
    const schema = isObject(media) ? media.schema : undefined;
    const type =
      schema !== undefined ? ctx.schemas.typeFor(schema, child(pointer, rawMediaType, 'schema'), typeHint) : undefined;
    return { mediaType, rawMediaType, kind, ...(type ? { type } : {}) };
  });
}

function buildRequestBody(ctx: Context, raw: unknown, pointer: string, operationHint: string): RequestBodyModel | undefined {
  if (raw === undefined) return undefined;
  const resolved = ctx.refs.follow(raw, pointer);
  if (!resolved || !isObject(resolved.value)) return undefined;
  const node = resolved.value;
  const component = componentKey(resolved.pointer, 'requestBodies');
  const hint = component !== undefined ? `${toTypeName(component)}Body` : `${operationHint}Request`;
  return {
    required: node.required === true,
    ...optionalString('description', node.description),
    contents: buildContents(ctx, node.content, child(resolved.pointer, 'content'), hint),
    ...(component !== undefined ? { component } : {}),
  };
}

function buildResponses(ctx: Context, raw: unknown, pointer: string, operationHint: string): ResponseModel[] {
  if (!isObject(raw)) return [];
  return Object.entries(raw).flatMap(([status, rawResponse]) => {
    const resolved = ctx.refs.follow(rawResponse, child(pointer, status));
    if (!resolved || !isObject(resolved.value)) return [];
    const node = resolved.value;
    const component = componentKey(resolved.pointer, 'responses');
    const hint = component !== undefined ? `${toTypeName(component)}Body` : `${operationHint}Response${pascalCase(status)}`;
    return [
      {
        status,
        ...optionalString('description', node.description),
        headers: buildHeaders(ctx, node.headers, child(resolved.pointer, 'headers'), hint),
        contents: buildContents(ctx, node.content, child(resolved.pointer, 'content'), hint),
        ...(component !== undefined ? { component } : {}),
      },
    ];
  });
}

function buildHeaders(ctx: Context, raw: unknown, pointer: string, responseHint: string): HeaderModel[] {
  if (!isObject(raw)) return [];
  return Object.entries(raw).flatMap(([name, rawHeader]) => {
    const resolved = ctx.refs.follow(rawHeader, child(pointer, name));
    if (!resolved || !isObject(resolved.value)) return [];
    const node = resolved.value;
    const component = componentKey(resolved.pointer, 'headers');
    const hint = component !== undefined ? toTypeName(component) : `${responseHint}Header${pascalCase(name)}`;
    return [
      {
        name,
        required: node.required === true,
        type: ctx.schemas.typeFor(node.schema ?? {}, child(resolved.pointer, 'schema'), hint),
        ...optionalString('description', node.description),
        ...exampleOf(node),
        ...(component !== undefined ? { component } : {}),
      },
    ];
  });
}
