// Resources da principal (D11, D12, D16, D36): um por grupo, só recebem a requisição, validam a
// entrada, conferem os escopos e chamam o service.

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

/** Alternativas de escopos exigidos (D13), ou `undefined` se a operação aceita requisição anônima. */
function scopeAlternatives(ctx: JavaContext, operation: OperationModel): string[][] | undefined {
  if (!ctx.principalOidc || operation.security.length === 0) return undefined;
  if (operation.security.some((r) => r.schemes.length === 0)) return undefined;
  return operation.security.map((r) => r.schemes.flatMap((s) => s.scopes.map((scope) => (scope.parameter ? `${scope.base}:*` : scope.raw))));
}

/**
 * Arquivo do record de parâmetros de uma operação (D49), que o Quarkus preenche de cada lugar
 * (`@BeanParam`). Leva a validação (D36) e a documentação (D47) de cada parâmetro.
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
 * Parâmetros de path, query e header de ${sig.operation.operationId}, lidos pelo Quarkus (@BeanParam)
 * e validados antes de chegar ao ${group.service.name} (D36).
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
    // Resumo e descrição ficam no @Operation, que vira a documentação (D47), em vez de um Javadoc.
    const lines: string[] = [];
    lines.push(`    @${file.use(`${RS}.${verb ?? 'GET'}`)}`, `    @${file.use(`${RS}.Path`)}(${stringLiteral(operation.path)})`);
    if (sig.response) lines.push(`    @${file.use(`${RS}.Produces`)}(${json})`);
    if (sig.body) lines.push(`    @${file.use(`${RS}.Consumes`)}(${json})`);
    const alternatives = scopeAlternatives(ctx, operation);
    if (alternatives) lines.push(`    @${file.use('io.quarkus.security.Authenticated')}`);
    if (operation.deprecated) lines.push('    @Deprecated');
    lines.push(...renderLines(operationAnnotations(ctx, operation, file), '    '));
    // A documentação do corpo fica no método, para a assinatura só ter o que o Java usa (D47).
    if (sig.body) lines.push(`    ${render(requestBodyAnnotation(ctx, operation.requestBody!, file), '    ')}`);

    // Path, query e header chegam num record (@BeanParam); o corpo e o UriInfo, à parte.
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
    // Com streaming (D30) o corpo é escrito item a item; a documentação continua no @APIResponse.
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
 * Endpoints do grupo ${group.plan.name} de ${principal.title}. Validam a entrada (D36), conferem os
 * escopos do token (D12) e delegam ao ${group.service.name}.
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
