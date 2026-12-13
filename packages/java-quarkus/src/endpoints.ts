// Resources da principal (D11, D12, D16, D36): um por grupo, só recebem a requisição, validam a
// entrada, conferem os escopos e chamam o service.

import { contextFields, type ArtifactGenerator, type GeneratedFile, type OperationModel } from '@scaffbuilder/core';
import { annotatedType, constraintAnnotations } from './constraints.ts';
import type { GroupInfo, JavaContext } from './context.ts';
import { groupCode } from './flows.ts';
import { render, renderLines } from './annotations.ts';
import { javaSource, JavaFile, stringLiteral } from './java.ts';
import { operationAnnotations, parameterAnnotation, requestBodyAnnotation } from './openapi.ts';
import { endpointSignature } from './operations.ts';

const RS = 'jakarta.ws.rs';
const HTTP_METHODS: Record<string, string> = { get: 'GET', post: 'POST', put: 'PUT', delete: 'DELETE', patch: 'PATCH', head: 'HEAD', options: 'OPTIONS' };
const PARAM_ANNOTATION = { path: 'PathParam', query: 'QueryParam', header: 'HeaderParam' } as const;

/** Alternativas de escopos exigidos (D13), ou `undefined` se a operação aceita requisição anônima. */
function scopeAlternatives(ctx: JavaContext, operation: OperationModel): string[][] | undefined {
  if (!ctx.principalOidc || operation.security.length === 0) return undefined;
  if (operation.security.some((r) => r.schemes.length === 0)) return undefined;
  return operation.security.map((r) => r.schemes.flatMap((s) => s.scopes.map((scope) => (scope.parameter ? `${scope.base}:*` : scope.raw))));
}

function resource(ctx: JavaContext, group: GroupInfo): GeneratedFile {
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

    // Um parâmetro por bloco, cada anotação na sua linha, como nos DTOs.
    const indent = '            ';
    const params = sig.params.map((p) => {
      const annotation = file.use(`${RS}.${PARAM_ANNOTATION[p.model.in as 'path' | 'query' | 'header']}`);
      const where = `${operation.operationId} › ${p.model.name}`;
      return [
        `@${annotation}(${stringLiteral(p.model.name)})`,
        render(parameterAnnotation(ctx, p.model, file), indent),
        ...constraintAnnotations(ctx, principal.model, p.model.type, p.model.required, file, where),
        `${annotatedType(ctx, principal, p.model.type, file, where, true)} ${p.java}`,
      ];
    });
    if (sig.body) {
      const where = `${operation.operationId} › corpo`;
      params.push([
        render(requestBodyAnnotation(ctx, operation.requestBody!, file), indent),
        ...constraintAnnotations(ctx, principal.model, sig.body.type, sig.body.required, file, where),
        `${annotatedType(ctx, principal, sig.body.type, file, where)} ${sig.body.java}`,
      ]);
    }
    params.push([`@${file.use(`${RS}.core.Context`)}`, `${file.use(`${RS}.core.UriInfo`)} uriInfo`]);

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
    const args = ['context', ...sig.params.map((p) => p.java), ...(sig.body ? [sig.body.java] : [])];
    body.push(`        return service.${sig.name}(${args.join(', ')});`);
    const response = sig.response ? ctx.javaType(principal, sig.response, file) : 'Void';
    const paramBlock = params.map((p) => p.map((line) => `${indent}${line}`).join('\n')).join(',\n\n');
    lines.push(`    public ${restResponse}<${response}> ${sig.name}(\n${paramBlock}) {\n${body.join('\n')}\n    }`);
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
  return javaSource(group.resource.pkg, group.resource.name, file, body);
}

export class EndpointGenerator implements ArtifactGenerator<JavaContext> {
  generate(ctx: JavaContext): GeneratedFile[] {
    return ctx.groups.map((group) => resource(ctx, group));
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
