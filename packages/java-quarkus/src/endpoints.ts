// Resources of the main API (D11, D12, D16, D36): one per group; they only receive the request,
// validate the input, check the scopes and call the service.

import { contextFields, type ArtifactGenerator, type GeneratedFile, type OperationModel } from '@scaffbuilder/core';
import { annotatedType, constraintAnnotations } from './constraints.ts';
import type { GroupInfo, JavaContext } from './context.ts';
import { groupCode } from './flows.ts';
import { render, renderLines } from './annotations.ts';
import { javaSource, JavaFile, stringLiteral } from './java.ts';
import { operationAnnotations, parameterAnnotation, requestBodyAnnotation } from './openapi.ts';
import { endpointSignature, paramKey, paramsRecord, type EndpointSignature, type ParamsRecord } from './operations.ts';
import { streamingPlan } from './streaming.ts';

const RS = 'jakarta.ws.rs';
const MAX_LINE = 110;
const HTTP_METHODS: Record<string, string> = { get: 'GET', post: 'POST', put: 'PUT', delete: 'DELETE', patch: 'PATCH', head: 'HEAD', options: 'OPTIONS' };
const PARAM_ANNOTATION = { path: 'PathParam', query: 'QueryParam', header: 'HeaderParam' } as const;

/** Alternatives of required scopes (D13), or `undefined` if the operation accepts anonymous requests. */
function scopeAlternatives(ctx: JavaContext, operation: OperationModel): string[][] | undefined {
  if (!ctx.principalOidc || operation.security.length === 0) return undefined;
  if (operation.security.some((r) => r.schemes.length === 0)) return undefined;
  return operation.security.map((r) => r.schemes.flatMap((s) => s.scopes.map((scope) => (scope.parameter ? `${scope.base}:*` : scope.raw))));
}

/**
 * File of an operation's parameters record (D49), which Quarkus fills from each location
 * (`@BeanParam`). It carries the validation (D36) and documentation (D47) of each parameter.
 */
function paramsRecordFile(ctx: JavaContext, group: GroupInfo, sig: EndpointSignature, record: ParamsRecord): GeneratedFile {
  const file = new JavaFile(record.ref.pkg);
  file.reserveName(record.ref.name);
  const parts = sig.params.map((p) => {
    const where = `${sig.operation.operationId} › ${p.model.name}`;
    const annotation = file.use(`${RS}.${PARAM_ANNOTATION[p.model.in as 'path' | 'query' | 'header']}`);
    return [
      `@${annotation}(${stringLiteral(p.model.name)})`,
      render(parameterAnnotation(ctx, p.model, file), '    '),
      ...constraintAnnotations(ctx, ctx.principal.model, p.model.type, p.model.required, file, where),
      `${annotatedType(ctx, ctx.principal, p.model.type, file, where, true)} ${record.components.get(paramKey(p))}`,
    ]
      .map((line) => `    ${line}`)
      .join('\n');
  });
  const body = `/**
 * Path, query and header parameters of ${sig.operation.operationId}, read by Quarkus (@BeanParam)
 * and validated before reaching ${group.service.name} (D36).
 */
public record ${record.ref.name}(
${parts.join(',\n\n')}
) {
}
`;
  return javaSource(record.ref.pkg, record.ref.name, file, body);
}

function resource(ctx: JavaContext, group: GroupInfo): GeneratedFile[] {
  const extra: GeneratedFile[] = [];
  const file = new JavaFile(group.resource.pkg);
  file.reserveName(group.resource.name);
  const principal = ctx.principal;
  const json = `${file.use(`${RS}.core.MediaType`)}.APPLICATION_JSON`;
  const restResponse = file.use('org.jboss.resteasy.reactive.RestResponse');
  let needsScopes = false;

  const methods = group.endpoints.map((endpoint) => {
    const sig = endpointSignature(ctx, endpoint.operationId);
    const operation = sig.operation;
    const verb = HTTP_METHODS[operation.method];
    if (!verb) ctx.warnOnce(`verb-principal-${operation.operationId}`, `O método HTTP ${operation.method.toUpperCase()} de ${operation.operationId} não é suportado.`);
    // Summary and description go in @Operation, which becomes the documentation (D47), instead of a Javadoc.
    const lines: string[] = [];
    lines.push(`    @${file.use(`${RS}.${verb ?? 'GET'}`)}`, `    @${file.use(`${RS}.Path`)}(${stringLiteral(operation.path)})`);
    if (sig.response) lines.push(`    @${file.use(`${RS}.Produces`)}(${json})`);
    if (sig.body) lines.push(`    @${file.use(`${RS}.Consumes`)}(${json})`);
    const alternatives = scopeAlternatives(ctx, operation);
    if (alternatives) lines.push(`    @${file.use('io.quarkus.security.Authenticated')}`);
    if (operation.deprecated) lines.push('    @Deprecated');
    lines.push(...renderLines(operationAnnotations(ctx, operation, file), '    '));
    // The body's documentation goes on the method, so the signature only has what Java uses (D47).
    if (sig.body) lines.push(`    ${render(requestBodyAnnotation(ctx, operation.requestBody!, file), '    ')}`);

    // Path, query and header arrive in a record (@BeanParam); the body and the UriInfo, separately.
    const record = paramsRecord(ctx, operation.operationId);
    if (record) extra.push(paramsRecordFile(ctx, group, sig, record));
    const params: string[] = [];
    if (record) params.push(`@${file.use('jakarta.validation.Valid')} @${file.use(`${RS}.BeanParam`)} ${file.use(record.ref.fqn)} params`);
    if (sig.body) {
      const where = `${operation.operationId} › corpo`;
      params.push(
        [
          ...constraintAnnotations(ctx, principal.model, sig.body.type, sig.body.required, file, where),
          `${annotatedType(ctx, principal, sig.body.type, file, where)} ${sig.body.java}`,
        ].join(' '),
      );
    }
    params.push(`@${file.use(`${RS}.core.Context`)} ${file.use(`${RS}.core.UriInfo`)} uriInfo`);

    const body: string[] = [];
    if (alternatives && alternatives.some((a) => a.length > 0)) {
      needsScopes = true;
      body.push(`        scopes.require(${alternatives.map((a) => `new String[] {${a.map(stringLiteral).join(', ')}}`).join(', ')});`);
    }
    const scopeParams = contextFields(operation)
      .filter((f) => f.path.startsWith('token.scope.'))
      .map((f) => f.path.slice('token.scope.'.length));
    const bases = scopeParams.map((parameter) => {
      const base = operation.security.flatMap((r) => r.schemes.flatMap((s) => s.scopes)).find((s) => s.parameter === parameter)?.base ?? parameter;
      return `${stringLiteral(parameter)}, ${stringLiteral(base)}`;
    });
    const map = file.use('java.util.Map');
    body.push(`        ${file.use(ctx.shared('RequestContext').fqn)} context = requestContexts.create(uriInfo, ${map}.of(${bases.join(', ')}));`);
    const args = ['context', ...(record ? ['params'] : []), ...(sig.body ? [sig.body.java] : [])];
    body.push(`        return service.${sig.name}(${args.join(', ')});`);
    // With streaming (D30) the body is written item by item; the documentation stays in @APIResponse.
    const response = !sig.response ? 'Void' : streamingPlan(ctx, endpoint) ? file.use(`${RS}.core.StreamingOutput`) : ctx.javaType(principal, sig.response, file);
    const header = `    public ${restResponse}<${response}> ${sig.name}(`;
    const signature =
      header.length + params.join(', ').length + 3 <= MAX_LINE
        ? `${header}${params.join(', ')}) {`
        : `${header}\n${params.map((p) => `            ${p}`).join(',\n')}) {`;
    lines.push(`${signature}\n${body.join('\n')}\n    }`);
    return lines.join('\n');
  });

  const inject = file.use('jakarta.inject.Inject');
  const fields = [
    `    @${inject}\n    ${file.use(group.service.fqn)} service;`,
    `    @${inject}\n    ${file.use(ctx.shared('RequestContexts').fqn)} requestContexts;`,
  ];
  if (needsScopes) fields.push(`    @${inject}\n    ${file.use(ctx.shared('Scopes').fqn)} scopes;`);

  const body = `/**
 * Endpoints of the ${group.plan.name} group of ${principal.title}. They validate the input (D36),
 * check the token's scopes (D12) and delegate to ${group.service.name}.
 */
@${file.use(`${RS}.Path`)}("/")
@${file.use('io.smallrye.common.annotation.RunOnVirtualThread')}
public class ${group.resource.name} {

${fields.join('\n\n')}

${methods.join('\n\n')}
}
`;
  return [javaSource(group.resource.pkg, group.resource.name, file, body), ...extra];
}

export class EndpointGenerator implements ArtifactGenerator<JavaContext> {
  generate(ctx: JavaContext): GeneratedFile[] {
    return ctx.groups.flatMap((group) => resource(ctx, group));
  }
}

export class ServiceGenerator implements ArtifactGenerator<JavaContext> {
  generate(ctx: JavaContext): GeneratedFile[] {
    return ctx.groups.flatMap((group) => {
      const code = groupCode(ctx, group);
      return [code.service, code.hooks, code.defaultHooks];
    });
  }
}

export class MapperGenerator implements ArtifactGenerator<JavaContext> {
  generate(ctx: JavaContext): GeneratedFile[] {
    return ctx.groups.map((group) => groupCode(ctx, group).mapper);
  }
}
