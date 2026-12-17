// Operation signatures, computed once and used by both callers and implementers: methods of the
// clients (secondary APIs) and of the resources/services (main API).

import {
  mappableContent,
  NameRegistry,
  successResponse,
  type HeaderModel,
  type OperationModel,
  type ParameterModel,
  type TypeRef,
} from '@scaffbuilder/core';
import { classRef, type ClassRef, type ClientInfo, type JavaContext } from './context.ts';
import { javaIdentifier, javaTypeName, RECORD_FORBIDDEN_COMPONENTS } from './java.ts';

export interface ParamInfo {
  model: ParameterModel;
  java: string;
}

export interface ClientMethod {
  operation: OperationModel;
  name: string;
  params: ParamInfo[];
  body?: { java: string; type: TypeRef; required: boolean };
  response?: TypeRef;
}

/** Variable names the generated code uses and that a parameter cannot have. */
export const RESERVED_VARIABLES = ['context', 'params', 'body', 'result', 'item', 'e', 'v', 'uriInfo', 'service', 'mapper', 'hooks', 'parallel', 'tasks', 'scopes', 'requestContexts'];

function isAuthHeader(client: ClientInfo, parameter: ParameterModel): boolean {
  const auth = client.plan.settings.auth;
  if (auth.kind === 'none') return false;
  if (parameter.in === 'header' && parameter.name.toLowerCase() === 'authorization') return auth.kind !== 'apiKey' || auth.name.toLowerCase() === 'authorization';
  if (auth.kind === 'apiKey' && parameter.in === auth.in && parameter.name.toLowerCase() === auth.name.toLowerCase()) return true;
  return false;
}

const clientCache = new WeakMap<ClientInfo, ClientMethod[]>();

/** Methods of a secondary API's client: only the operations in use, in spec order. */
export function clientMethods(ctx: JavaContext, client: ClientInfo): ClientMethod[] {
  const cached = clientCache.get(client);
  if (cached) return cached;
  const methodNames = new NameRegistry();
  const methods: ClientMethod[] = [];
  for (const operationId of client.plan.operations) {
    const operation = client.model.operations.find((o) => o.operationId === operationId);
    if (!operation) continue;
    const names = new NameRegistry();
    const params: ParamInfo[] = [];
    for (const parameter of operation.parameters) {
      if (parameter.in === 'cookie') {
        ctx.warnOnce(`cookie-${client.apiId}-${operationId}-${parameter.name}`, `O parâmetro de cookie ${parameter.name} de ${operationId} (${client.title}) não é enviado; cookies ainda não são gerados.`);
        continue;
      }
      if (isAuthHeader(client, parameter)) continue;
      params.push({ model: parameter, java: names.reserve(javaIdentifier(parameter.name)) });
    }
    const requestBody = mappableContent(operation.requestBody?.contents);
    const response = mappableContent(successResponse(operation)?.contents);
    for (const content of [requestBody, response]) {
      if (content?.kind === 'jwt') {
        ctx.warnOnce(`jwt-${client.apiId}-${operationId}`, `${operationId} (${client.title}) usa application/jwt; a assinatura JWS ainda não é gerada (D15) e o corpo vai como JSON.`);
      }
    }
    methods.push({
      operation,
      name: methodNames.reserve(javaIdentifier(operation.operationId)),
      params,
      ...(requestBody?.type ? { body: { java: names.reserve('body'), type: requestBody.type, required: operation.requestBody?.required ?? false } } : {}),
      ...(response?.type ? { response: response.type } : {}),
    });
  }
  clientCache.set(client, methods);
  return methods;
}

export function clientMethod(ctx: JavaContext, apiId: string, operationId: string): { client: ClientInfo; method: ClientMethod } | undefined {
  const client = ctx.client(apiId);
  const method = client ? clientMethods(ctx, client).find((m) => m.operation.operationId === operationId) : undefined;
  return client && method ? { client, method } : undefined;
}

export interface EndpointSignature {
  operation: OperationModel;
  name: string;
  params: ParamInfo[];
  body?: { java: string; type: TypeRef; required: boolean };
  /** Type of the success response body. */
  response?: TypeRef;
  /** Status of the success response (200 for `2XX`). */
  status: number;
  headers: HeaderModel[];
}

const endpointCache = new WeakMap<JavaContext, Map<string, EndpointSignature>>();

/** Signature of a main API operation, the same in the resource, the service and the hooks. */
export function endpointSignature(ctx: JavaContext, operationId: string): EndpointSignature {
  if (!endpointCache.has(ctx)) endpointCache.set(ctx, new Map());
  const cache = endpointCache.get(ctx)!;
  const cached = cache.get(operationId);
  if (cached) return cached;
  const operation = ctx.plan.principal.model.operations.find((o) => o.operationId === operationId)!;
  const names = new NameRegistry();
  for (const reserved of RESERVED_VARIABLES) names.reserve(reserved);
  const params = operation.parameters
    .filter((p) => p.in !== 'cookie')
    .map((p) => ({ model: p, java: names.reserve(javaIdentifier(p.name)) }));
  const requestBody = mappableContent(operation.requestBody?.contents);
  const success = successResponse(operation);
  const response = mappableContent(success?.contents);
  const status = success && /^\d{3}$/.test(success.status) ? Number(success.status) : 200;
  const signature: EndpointSignature = {
    operation,
    name: javaIdentifier(operation.operationId),
    params,
    ...(requestBody?.type ? { body: { java: 'body', type: requestBody.type, required: operation.requestBody?.required ?? false } } : {}),
    ...(response?.type ? { response: response.type } : {}),
    status,
    headers: success?.headers ?? [],
  };
  cache.set(operationId, signature);
  return signature;
}

/** Record with the path, query and header parameters of a main API operation (D49). */
export interface ParamsRecord {
  ref: ClassRef;
  /** Component name of each parameter, by the key `<in>.<name>` (`header.x-fapi-interaction-id`). */
  components: Map<string, string>;
}

const recordCache = new WeakMap<JavaContext, Map<string, ParamsRecord>>();

/**
 * Parameters record of an operation, or `undefined` if it has no parameters. The records of all
 * operations are computed together, in group order, so the names don't depend on who asks first
 * (resource, service or mapper).
 */
export function paramsRecord(ctx: JavaContext, operationId: string): ParamsRecord | undefined {
  let records = recordCache.get(ctx);
  if (!records) {
    records = new Map();
    const registries = new Map<string, NameRegistry>();
    for (const group of ctx.groups) {
      for (const endpoint of group.endpoints) {
        const sig = endpointSignature(ctx, endpoint.operationId);
        if (sig.params.length === 0) continue;
        const pkg = `${group.pkg.resource}.params`;
        if (!registries.has(pkg)) registries.set(pkg, new NameRegistry());
        const names = new NameRegistry();
        for (const forbidden of RECORD_FORBIDDEN_COMPONENTS) names.reserve(forbidden);
        records.set(endpoint.operationId, {
          ref: classRef(pkg, registries.get(pkg)!.reserve(`${javaTypeName(sig.name)}Params`)),
          components: new Map(sig.params.map((p) => [paramKey(p), names.reserve(p.java)])),
        });
      }
    }
    recordCache.set(ctx, records);
  }
  return records.get(operationId);
}

export function paramKey(param: ParamInfo): string {
  return `${param.model.in}.${param.model.name}`;
}
