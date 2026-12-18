// Error envelope of the main API (D23): builds the error type most used in the spec's error
// responses, filling the fields that look like a code, title, detail and date-time.
// The field-name patterns include Portuguese names on purpose: they match the specs' fields.

import type { GeneratedFile, TypeRef } from '@scaffbuilder/core';
import type { JavaContext } from './context.ts';
import { javaSource, JavaFile } from './java.ts';

const CODE = /^(code|codigo|errorcode|codigoerro)$/i;
const TITLE = /^(title|titulo|reason|motivo)$/i;
const DETAIL = /^(detail|detalhe|details|detalhes|message|mensagem|description|descricao)$/i;
const MOMENT = /(date|time|data|hora|timestamp)/i;

export function errorResponsesFile(ctx: JavaContext): GeneratedFile {
  const pkg = ctx.shared('ErrorResponses').pkg;
  const file = new JavaFile(pkg);
  const api = ctx.principal;
  const errorType = ctx.plan.principal.errorType;

  const value = (ref: TypeRef, name: string, depth: number): string | undefined => {
    if (ref.kind === 'primitive' && ref.type === 'string') {
      if (ref.format === 'date-time') {
        return MOMENT.test(name)
          ? `${file.use('java.time.LocalDateTime')}.now(${file.use('java.time.ZoneOffset')}.UTC).truncatedTo(${file.use('java.time.temporal.ChronoUnit')}.SECONDS)`
          : undefined;
      }
      if (ref.format) return undefined;
      if (CODE.test(name)) return 'error.code()';
      if (TITLE.test(name)) return 'error.title()';
      if (DETAIL.test(name)) return 'error.detail()';
      return undefined;
    }
    if (ref.kind === 'named') return build(ref.name, depth + 1);
    if (ref.kind === 'array' && ref.items.kind === 'named') {
      const item = build(ref.items.name, depth + 1);
      return item ? `${file.use('java.util.List')}.of(${item})` : undefined;
    }
    return undefined;
  };

  const build = (typeName: string, depth: number): string | undefined => {
    const dto = api.dtos.get(typeName);
    if (!dto || depth > 4 || (dto.form !== 'record' && dto.form !== 'class')) return undefined;
    const args = dto.properties.map((p) => value(p.type, p.json, depth));
    if (args.every((a) => a === undefined)) return undefined;
    const lines = args.map((a, i) => `${a ?? 'null'}${a === undefined && dto.properties[i]!.required ? ` /* TODO: ${dto.properties[i]!.json} is required */` : ''}`);
    const pad = ' '.repeat(12 + depth * 4);
    return `new ${file.use(dto.ref.fqn)}(\n${lines.map((l) => `${pad}${l}`).join(',\n')})`;
  };

  let body = errorType ? build(errorType, 0) : undefined;
  let description: string;
  if (body) {
    description = `shaped as ${errorType}, the error type the main API's spec uses most`;
  } else {
    ctx.warnOnce('error-envelope', errorType
      ? `O envelope de erro ${errorType} não tem campos de código, título ou detalhe reconhecíveis; a resposta de erro sai como {"code", "message"}.`
      : 'A spec da principal não declara um corpo de erro; a resposta de erro sai como {"code", "message"}.');
    const map = file.use('java.util.Map');
    body = `${map}.of("code", error.code(), "message", error.detail())`;
    description = 'shaped as {"code", "message"}, because the main API\'s spec has no recognizable error envelope';
  }

  const applicationScoped = file.use('jakarta.enterprise.context.ApplicationScoped');
  const defaultBean = file.use('io.quarkus.arc.DefaultBean');
  return javaSource(
    pkg,
    'ErrorResponses',
    file,
    `/**
 * Body of the main API's error responses (D23), ${description}.
 * To change it, create a bean in src/main that extends this class.
 */
@${applicationScoped}
@${defaultBean}
public class ErrorResponses {

    public Object body(ApiException error) {
        return ${body};
    }
}
`,
  );
}
