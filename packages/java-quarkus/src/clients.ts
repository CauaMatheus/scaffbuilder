// Clients of the secondary APIs (D14, D23): REST client interface, authentication filter, error
// translation and, for custom authentication, the TokenProvider.

import type { ArtifactGenerator, GeneratedFile } from '@scaffbuilder/core';
import type { ClientInfo, JavaContext } from './context.ts';
import { javadoc, javaSource, JavaFile, stringLiteral } from './java.ts';
import { clientMethods } from './operations.ts';
import { streamedOperations, streamMethodName } from './streaming.ts';

const RS = 'jakarta.ws.rs';
const HTTP_METHODS: Record<string, string> = { get: 'GET', post: 'POST', put: 'PUT', delete: 'DELETE', patch: 'PATCH', head: 'HEAD', options: 'OPTIONS' };
const PARAM_ANNOTATION = { path: 'PathParam', query: 'QueryParam', header: 'HeaderParam' } as const;
const GENERIC_DETAIL = 'Failed to call a service this API depends on.';

export class ClientGenerator implements ArtifactGenerator<JavaContext> {
  generate(ctx: JavaContext): GeneratedFile[] {
    return ctx.clients.flatMap((client) => [
      clientInterface(ctx, client),
      errorsClass(ctx, client),
      ...authFiles(ctx, client),
    ]);
  }
}

function clientInterface(ctx: JavaContext, client: ClientInfo): GeneratedFile {
  const file = new JavaFile(client.pkg);
  file.reserveName(client.client.name);
  const annotations = [
    `@${file.use('org.eclipse.microprofile.rest.client.inject.RegisterRestClient')}(configKey = ${stringLiteral(client.codeName)})`,
    `@${file.use('org.eclipse.microprofile.rest.client.annotation.RegisterProvider')}(${file.use(client.errors.fqn)}.class)`,
  ];
  if (client.auth) annotations.push(`@${file.use('org.eclipse.microprofile.rest.client.annotation.RegisterProvider')}(${file.use(client.auth.fqn)}.class)`);
  const auth = client.plan.settings.auth;
  if (auth.kind === 'clientCredentials') annotations.push(`@${file.use('io.quarkus.oidc.client.filter.OidcClientFilter')}(${stringLiteral(client.codeName)})`);
  if (auth.kind === 'propagate') annotations.push(`@${file.use('io.quarkus.oidc.token.propagation.common.AccessToken')}`);

  const json = `${file.use(`${RS}.core.MediaType`)}.APPLICATION_JSON`;
  const streamed = streamedOperations(ctx);
  const methods = clientMethods(ctx, client).map((method) => {
    const verb = HTTP_METHODS[method.operation.method];
    if (!verb) {
      ctx.warnOnce(`verb-${client.apiId}-${method.name}`, `O método HTTP ${method.operation.method.toUpperCase()} de ${method.operation.operationId} não é suportado pelo REST client.`);
    }
    const lines: string[] = [];
    const doc = javadoc(method.operation.summary ?? method.operation.description, '    ');
    if (doc) lines.push(doc.trimEnd());
    lines.push(`    @${file.use(`${RS}.${verb ?? 'GET'}`)}`);
    lines.push(`    @${file.use(`${RS}.Path`)}(${stringLiteral(method.operation.path)})`);
    if (method.response) lines.push(`    @${file.use(`${RS}.Produces`)}(${json})`);
    if (method.body) lines.push(`    @${file.use(`${RS}.Consumes`)}(${json})`);
    const params = method.params.map((p) => {
      const annotation = file.use(`${RS}.${PARAM_ANNOTATION[p.model.in as 'path' | 'query' | 'header']}`);
      return `@${annotation}(${stringLiteral(p.model.name)}) ${ctx.javaType(client, p.model.type, file, true)} ${p.java}`;
    });
    if (method.body) params.push(`${ctx.javaType(client, method.body.type, file)} ${method.body.java}`);
    const returns = method.response ? ctx.javaType(client, method.response, file) : 'void';
    const signature = params.length > 2 ? `(\n${params.map((p) => `            ${p}`).join(',\n')})` : `(${params.join(', ')})`;
    lines.push(`    ${returns} ${method.name}${signature};`);
    if (streamed.has(`${client.apiId}|${method.operation.operationId}`)) {
      // The same operation, with the body as a stream: read item by item for the streamed response (D30).
      const head = lines.filter((l) => !l.trimStart().startsWith('/**') && !l.trimStart().startsWith('*'));
      head[head.length - 1] = `    ${file.use('java.io.InputStream')} ${streamMethodName(ctx, client, method)}${signature};`;
      lines.push('', `    /** ${method.name} with the body as a stream, for the streamed response (D30). */`, ...head);
    }
    return lines.join('\n');
  });

  const body = `/**
 * Client of ${client.title}. Address, timeout and authentication live in the configuration under
 * the key {@code ${client.codeName}} (D43).
 */
${annotations.join('\n')}
public interface ${client.client.name} {

${methods.join('\n\n')}
}
`;
  return javaSource(client.pkg, client.client.name, file, body);
}

/** Error translation of this secondary API (D23). */
function errorsClass(ctx: JavaContext, client: ClientInfo): GeneratedFile {
  const file = new JavaFile(client.pkg);
  const name = client.errors.name;
  file.reserveName(name);
  const rules = client.plan.settings.errorRules;
  const exact = rules.filter((r) => /^\d{3}$/.test(r.from));
  const ranges = rules.filter((r) => /^[1-5]XX$/.test(r.from));
  const byDefault = rules.find((r) => r.from === 'default')?.to;
  const timeout = rules.find((r) => r.from === 'timeout')?.to ?? byDefault ?? 504;
  const invalid = byDefault ?? 500;
  const lines = [
    ...exact.map((r) => `        if (status == ${r.from}) {\n            return ${r.to};\n        }`),
    ...ranges.map((r) => {
      const low = Number(r.from[0]) * 100;
      return `        if (status >= ${low} && status <= ${low + 99}) {\n            return ${r.to};\n        }`;
    }),
    `        return ${byDefault ?? 500};`,
  ];
  const apiException = file.use(ctx.shared('ApiException').fqn);
  const calls = file.use(ctx.shared('Calls').fqn);
  const response = file.use(`${RS}.core.Response`);
  const logger = file.use('org.jboss.logging.Logger');
  const table = rules.map((r) => `${r.from} → ${r.to}`).join(', ');
  const body = `/**
 * Translates the errors of ${client.title} into those of the main API (D23): ${table || 'no rules'}.
 * The main API's caller gets a generic message; the details go to the log.
 */
public class ${name} implements ${file.use('org.eclipse.microprofile.rest.client.ext.ResponseExceptionMapper')}<${apiException}> {

    private static final ${logger} LOG = ${logger}.getLogger(${name}.class);
    private static final String API = ${stringLiteral(client.codeName)};
    private static final String DETAIL = ${stringLiteral(GENERIC_DETAIL)};

    /** Status used when the call times out. */
    public static final int TIMEOUT_STATUS = ${timeout};
    /** Status used when the response cannot be read or does not follow the contract (D42). */
    public static final int INVALID_RESPONSE_STATUS = ${invalid};

    @Override
    public ${apiException} toThrowable(${response} response) {
        int status = response.getStatus();
        LOG.warnf("%s answered HTTP %d", API, status);
        return ${apiException}.of(statusFor(status), DETAIL, null);
    }

    @Override
    public boolean handles(int status, ${file.use(`${RS}.core.MultivaluedMap`)}<String, Object> headers) {
        return status >= 400;
    }

    /** Main API status for an HTTP error of this API. */
    public static int statusFor(int status) {
${lines.join('\n')}
    }

    /** Failure without an HTTP response: timeout, refused connection or unreadable response. */
    public static ${apiException} failure(RuntimeException error) {
        if (${calls}.isTimeout(error)) {
            LOG.warnf(error, "%s did not answer in time", API);
            return ${apiException}.of(TIMEOUT_STATUS, DETAIL, error);
        }
        LOG.warnf(error, "%s: call failed", API);
        return ${apiException}.of(INVALID_RESPONSE_STATUS, DETAIL, error);
    }
}
`;
  return javaSource(client.pkg, name, file, body);
}

function authFiles(ctx: JavaContext, client: ClientInfo): GeneratedFile[] {
  if (!client.auth) return [];
  const auth = client.plan.settings.auth;
  const files: GeneratedFile[] = [];
  const file = new JavaFile(client.pkg);
  file.reserveName(client.auth.name);
  const config = () => `${file.use('org.eclipse.microprofile.config.ConfigProvider')}.getConfig()`;
  const value = (key: string) => `${config()}.getValue(${stringLiteral(`${client.configPrefix}.${key}`)}, String.class)`;
  const authorization = `${file.use(`${RS}.core.HttpHeaders`)}.AUTHORIZATION`;
  let statements: string;
  let description: string;
  switch (auth.kind) {
    case 'apiKey':
      description = `API key in the ${auth.in === 'query' ? 'query parameter' : 'header'} ${auth.name}`;
      statements =
        auth.in === 'query'
          ? `        request.setUri(${file.use(`${RS}.core.UriBuilder`)}.fromUri(request.getUri()).queryParam(${stringLiteral(auth.name)}, ${value('api-key')}).build());`
          : `        request.getHeaders().putSingle(${stringLiteral(auth.name)}, ${value('api-key')});`;
      break;
    case 'basic':
      description = 'basic authentication';
      statements = `        String credentials = ${value('username')} + ":" + ${value('password')};
        String encoded = ${file.use('java.util.Base64')}.getEncoder().encodeToString(credentials.getBytes(${file.use('java.nio.charset.StandardCharsets')}.UTF_8));
        request.getHeaders().putSingle(${authorization}, "Basic " + encoded);`;
      break;
    case 'bearer':
      description = 'fixed bearer token';
      statements = `        request.getHeaders().putSingle(${authorization}, "Bearer " + ${value('token')});`;
      break;
    default:
      description = `token from ${client.tokenProvider!.name}`;
      statements = `        String token = ${file.use('jakarta.enterprise.inject.spi.CDI')}.current().select(${file.use(client.tokenProvider!.fqn)}.class).get().token();
        request.getHeaders().putSingle(${authorization}, "Bearer " + token);`;
  }
  const priorities = file.use(`${RS}.Priorities`);
  files.push(
    javaSource(
      client.pkg,
      client.auth.name,
      file,
      `/**
 * Authentication of the calls to ${client.title}: ${description} (D14). The secrets come from
 * environment variables, never from the project.
 */
@${file.use('jakarta.annotation.Priority')}(${priorities}.AUTHENTICATION)
public class ${client.auth.name} implements ${file.use(`${RS}.client.ClientRequestFilter`)} {

    @Override
    public void filter(${file.use(`${RS}.client.ClientRequestContext`)} request) {
${statements}
    }
}
`,
    ),
  );

  if (client.tokenProvider && client.defaultTokenProvider) {
    const providerFile = new JavaFile(client.pkg);
    files.push(
      javaSource(
        client.pkg,
        client.tokenProvider.name,
        providerFile,
        `/**
 * How the service gets the access token to call ${client.title} (D14). The spec requires a user
 * token, which scaffbuilder cannot obtain. Implement this interface in src/main with an
 * {@code @ApplicationScoped} bean; it replaces {@link ${client.defaultTokenProvider.name}}.
 */
public interface ${client.tokenProvider.name} {

    /** Access token, without the "Bearer" prefix. */
    String token();
}
`,
      ),
    );
    const defaultFile = new JavaFile(client.pkg);
    files.push(
      javaSource(
        client.pkg,
        client.defaultTokenProvider.name,
        defaultFile,
        `/**
 * Default implementation, only so the project compiles: it fails until yours exists in src/main.
 */
@${defaultFile.use('jakarta.enterprise.context.ApplicationScoped')}
@${defaultFile.use('io.quarkus.arc.DefaultBean')}
public class ${client.defaultTokenProvider.name} implements ${client.tokenProvider.name} {

    @Override
    public String token() {
        throw new UnsupportedOperationException("TODO: implement ${client.tokenProvider.name} in src/main (D14).");
    }
}
`,
      ),
    );
  }
  return files;
}

