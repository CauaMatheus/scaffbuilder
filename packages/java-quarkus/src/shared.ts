// Infraestrutura compartilhada do projeto gerado (pacote `shared`, D21): só código fixo,
// que não depende das specs. O envelope de erro, que depende da spec, fica em errors.ts.

import type { GeneratedFile } from '@scaffbuilder/core';
import type { JavaContext } from './context.ts';
import { GENERATED_HEADER, javaPath } from './java.ts';

function source(ctx: JavaContext, name: string, imports: string[], body: string): GeneratedFile {
  const importBlock = imports.length > 0 ? `${[...imports].sort().map((i) => `import ${i};`).join('\n')}\n\n` : '';
  return { path: javaPath('generated', ctx.sharedPkg, name), content: `${GENERATED_HEADER}\npackage ${ctx.sharedPkg};\n\n${importBlock}${body.trim()}\n` };
}

export function sharedFiles(ctx: JavaContext): GeneratedFile[] {
  const files: GeneratedFile[] = [
    source(
      ctx,
      'ApiException',
      ['jakarta.ws.rs.core.Response'],
      `
/**
 * Erro que vira uma resposta de erro da API principal, no envelope da spec (D23).
 */
public class ApiException extends RuntimeException {

    private final int status;
    private final String code;
    private final String title;
    private final String detail;

    public ApiException(int status, String code, String title, String detail) {
        this(status, code, title, detail, null);
    }

    public ApiException(int status, String code, String title, String detail, Throwable cause) {
        super(status + " " + code + ": " + detail, cause);
        this.status = status;
        this.code = code;
        this.title = title;
        this.detail = detail;
    }

    /** Erro com código e título tirados do status HTTP. */
    public static ApiException of(int status, String detail, Throwable cause) {
        Response.Status known = Response.Status.fromStatusCode(status);
        String title = known != null ? known.getReasonPhrase() : "HTTP " + status;
        String code = known != null ? known.name() : "HTTP_" + status;
        return new ApiException(status, code, title, detail, cause);
    }

    /** Operação sem fluxo no scaffbuilder (D11). */
    public static ApiException notImplemented(String operation) {
        return of(501, "A operação " + operation + " ainda não foi implementada.", null);
    }

    public int status() {
        return status;
    }

    public String code() {
        return code;
    }

    public String title() {
        return title;
    }

    public String detail() {
        return detail;
    }
}
`,
    ),
    source(
      ctx,
      'ApiExceptionMapper',
      ['jakarta.inject.Inject', 'jakarta.ws.rs.core.MediaType', 'jakarta.ws.rs.core.Response', 'jakarta.ws.rs.ext.ExceptionMapper', 'jakarta.ws.rs.ext.Provider', 'org.jboss.logging.Logger'],
      `
/**
 * Transforma {@link ApiException} na resposta de erro da spec da principal (D23).
 */
@Provider
public class ApiExceptionMapper implements ExceptionMapper<ApiException> {

    private static final Logger LOG = Logger.getLogger(ApiExceptionMapper.class);

    @Inject
    ErrorResponses errors;

    @Override
    public Response toResponse(ApiException exception) {
        if (exception.status() >= 500) {
            LOG.warn(exception.getMessage(), exception.getCause());
        }
        return Response.status(exception.status())
                .type(MediaType.APPLICATION_JSON)
                .entity(errors.body(exception))
                .build();
    }
}
`,
    ),
    source(
      ctx,
      'CallInfo',
      [],
      `
/**
 * Uma chamada a uma API secundária, para os hooks (D4).
 *
 * @param operation operação da principal em que a chamada acontece
 * @param call id da chamada no fluxo (call-1, call-2…)
 * @param api nome no código da API chamada
 * @param apiOperation operação chamada
 */
public record CallInfo(String operation, String call, String api, String apiOperation) {
}
`,
    ),
    source(
      ctx,
      'Calls',
      ['java.util.function.Function', 'java.util.function.Supplier'],
      `
/**
 * Execução das chamadas às secundárias.
 */
public final class Calls {

    private Calls() {
    }

    /**
     * Executa a chamada. Erros HTTP já chegam como {@link ApiException}, traduzidos pela tabela da
     * API (D23); falhas de conexão, timeout e respostas que não podem ser lidas passam por {@code translate}.
     */
    public static <T> T run(Supplier<T> call, Function<RuntimeException, ApiException> translate) {
        try {
            return call.get();
        } catch (ApiException e) {
            throw e;
        } catch (RuntimeException e) {
            throw translate.apply(e);
        }
    }

    /** A falha foi um timeout? */
    public static boolean isTimeout(Throwable error) {
        for (Throwable t = error; t != null; t = t.getCause() == t ? null : t.getCause()) {
            if (t instanceof java.net.SocketTimeoutException
                    || t instanceof java.util.concurrent.TimeoutException
                    || t.getClass().getSimpleName().contains("Timeout")) {
                return true;
            }
        }
        return false;
    }
}
`,
    ),
    source(
      ctx,
      'Nulls',
      ['java.util.List', 'java.util.function.Function'],
      `
/**
 * Navegação segura: um campo ausente no meio do caminho vira {@code null}, não uma exceção.
 */
public final class Nulls {

    private Nulls() {
    }

    public static <T, R> R get(T value, Function<T, R> accessor) {
        return value == null ? null : accessor.apply(value);
    }

    public static <T> List<T> list(List<T> value) {
        return value == null ? List.of() : value;
    }

    public static <T> T as(Object value, Class<T> type) {
        return type.isInstance(value) ? type.cast(value) : null;
    }
}
`,
    ),
    source(
      ctx,
      'Guards',
      ['java.math.BigDecimal', 'java.util.Objects'],
      `
/**
 * Operadores das condições das chamadas (D9).
 */
public final class Guards {

    private Guards() {
    }

    public static boolean isTrue(Boolean value) {
        return Boolean.TRUE.equals(value);
    }

    public static boolean isFalse(Boolean value) {
        return Boolean.FALSE.equals(value);
    }

    public static boolean exists(Object value) {
        return value != null;
    }

    public static boolean equalTo(Object value, Object expected) {
        if (value instanceof BigDecimal a && expected instanceof BigDecimal b) {
            return a.compareTo(b) == 0;
        }
        return Objects.equals(value, expected);
    }

    public static boolean in(Object value, Object... expected) {
        for (Object candidate : expected) {
            if (equalTo(value, candidate)) {
                return true;
            }
        }
        return false;
    }
}
`,
    ),
    source(
      ctx,
      'Tasks',
      [
        'java.util.ArrayList',
        'java.util.List',
        'java.util.concurrent.Callable',
        'java.util.concurrent.CompletionService',
        'java.util.concurrent.ExecutionException',
        'java.util.concurrent.ExecutorCompletionService',
        'java.util.concurrent.ExecutorService',
        'java.util.concurrent.Executors',
        'java.util.concurrent.Future',
        'org.eclipse.microprofile.context.ThreadContext',
      ],
      `
/**
 * Tarefas em virtual threads que terminam juntas: {@link #join()} espera todas e, na primeira
 * falha, cancela as outras e relança o erro (D16). O contexto da requisição (CDI, segurança)
 * vai junto para cada tarefa.
 */
public final class Tasks implements AutoCloseable {

    private final ThreadContext threadContext;
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();
    private final CompletionService<Object> completion = new ExecutorCompletionService<>(executor);
    private final List<Future<?>> futures = new ArrayList<>();
    private volatile boolean failed;

    Tasks(ThreadContext threadContext) {
        this.threadContext = threadContext;
    }

    @SuppressWarnings("unchecked")
    public <T> Future<T> fork(Callable<T> task) {
        Callable<T> contextual = threadContext.contextualCallable(task);
        Future<Object> future = completion.submit(() -> {
            try {
                return contextual.call();
            } catch (Exception | Error e) {
                failed = true;
                throw e;
            }
        });
        futures.add(future);
        return (Future<T>) future;
    }

    /** Alguma tarefa já falhou. */
    public boolean failed() {
        return failed;
    }

    public void join() {
        for (int i = 0; i < futures.size(); i++) {
            try {
                completion.take().get();
            } catch (ExecutionException e) {
                cancelAll();
                throw unchecked(e.getCause());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                cancelAll();
                throw new IllegalStateException("Interrompido esperando as chamadas em paralelo", e);
            }
        }
    }

    private void cancelAll() {
        for (Future<?> future : futures) {
            future.cancel(true);
        }
    }

    private static RuntimeException unchecked(Throwable error) {
        if (error instanceof RuntimeException runtime) {
            return runtime;
        }
        if (error instanceof Error fatal) {
            throw fatal;
        }
        return new IllegalStateException(error);
    }

    @Override
    public void close() {
        executor.shutdownNow();
    }
}
`,
    ),
    source(
      ctx,
      'Parallel',
      [
        'jakarta.enterprise.context.ApplicationScoped',
        'jakarta.inject.Inject',
        'java.util.ArrayList',
        'java.util.List',
        'java.util.concurrent.Future',
        'java.util.concurrent.Semaphore',
        'java.util.function.Function',
        'org.eclipse.microprofile.context.ThreadContext',
      ],
      `
/**
 * Chamadas em paralelo (D16): mantém a ordem, respeita o limite de concorrência e cancela o
 * resto na primeira falha.
 */
@ApplicationScoped
public class Parallel {

    @Inject
    ThreadContext threadContext;

    public Tasks tasks() {
        return new Tasks(threadContext);
    }

    /**
     * Aplica {@code fn} a cada item, com no máximo {@code limit} itens ao mesmo tempo. Só
     * {@code limit} tarefas existem por vez, para a memória não crescer com o tamanho da lista.
     */
    public <T, R> List<R> map(List<T> items, int limit, Function<T, R> fn) {
        if (items == null || items.isEmpty()) {
            return List.of();
        }
        Semaphore permits = new Semaphore(Math.max(1, limit));
        List<Future<R>> futures = new ArrayList<>(items.size());
        try (Tasks tasks = tasks()) {
            for (T item : items) {
                permits.acquireUninterruptibly();
                if (tasks.failed()) {
                    permits.release();
                    break;
                }
                futures.add(tasks.fork(() -> {
                    try {
                        return fn.apply(item);
                    } finally {
                        permits.release();
                    }
                }));
            }
            tasks.join();
        }
        List<R> results = new ArrayList<>(futures.size());
        for (Future<R> future : futures) {
            results.add(future.resultNow());
        }
        return results;
    }
}
`,
    ),
    source(
      ctx,
      'RequestContext',
      ['java.time.LocalDateTime', 'java.util.Map'],
      `
/**
 * Dados do nó Contexto (D7) de uma requisição.
 *
 * @param requestUri URI completa da requisição recebida
 * @param now data e hora da requisição, em UTC
 * @param scopes valores dos escopos parametrizados do token, por parâmetro ({@code consentId})
 */
public record RequestContext(String requestUri, LocalDateTime now, Map<String, String> scopes) {

    /** Valor de um escopo parametrizado: com {@code consent:urn:abc} no token, {@code scope("consentId")} é {@code urn:abc}. */
    public String scope(String parameter) {
        return scopes.get(parameter);
    }
}
`,
    ),
    source(
      ctx,
      'RequestContexts',
      [
        'io.quarkus.security.identity.SecurityIdentity',
        'jakarta.enterprise.context.ApplicationScoped',
        'jakarta.enterprise.inject.Instance',
        'jakarta.inject.Inject',
        'jakarta.ws.rs.core.UriInfo',
        'java.time.LocalDateTime',
        'java.time.ZoneOffset',
        'java.time.temporal.ChronoUnit',
        'java.util.LinkedHashMap',
        'java.util.Map',
      ],
      `
/**
 * Monta o {@link RequestContext} de cada requisição.
 */
@ApplicationScoped
public class RequestContexts {

    @Inject
    Instance<SecurityIdentity> identity;

    /**
     * @param scopeBases para cada parâmetro de escopo ({@code consentId}), a base do escopo no
     *     token ({@code consent})
     */
    public RequestContext create(UriInfo uriInfo, Map<String, String> scopeBases) {
        Map<String, String> values = new LinkedHashMap<>();
        if (!scopeBases.isEmpty() && identity.isResolvable() && !identity.get().isAnonymous()) {
            for (String role : identity.get().getRoles()) {
                for (Map.Entry<String, String> base : scopeBases.entrySet()) {
                    String prefix = base.getValue() + ":";
                    if (role.startsWith(prefix)) {
                        values.putIfAbsent(base.getKey(), role.substring(prefix.length()));
                    }
                }
            }
        }
        // Sem fração de segundo: padrões comuns de date-time (como os do Open Finance) não a aceitam.
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.SECONDS);
        return new RequestContext(uriInfo.getRequestUri().toString(), now, Map.copyOf(values));
    }
}
`,
    ),
    source(
      ctx,
      'UtcDateTime',
      [
        'com.fasterxml.jackson.core.JsonGenerator',
        'com.fasterxml.jackson.core.JsonParser',
        'com.fasterxml.jackson.databind.DeserializationContext',
        'com.fasterxml.jackson.databind.SerializerProvider',
        'com.fasterxml.jackson.databind.deser.std.StdDeserializer',
        'com.fasterxml.jackson.databind.ser.std.StdSerializer',
        'java.io.IOException',
        'java.time.LocalDateTime',
        'java.time.OffsetDateTime',
        'java.time.ZoneOffset',
        'java.time.format.DateTimeFormatter',
        'java.time.temporal.ChronoField',
        'java.time.temporal.TemporalAccessor',
      ],
      `
/**
 * {@code date-time} como {@link LocalDateTime} em UTC (D24): na leitura, qualquer fuso vira UTC;
 * na escrita, o valor sai com {@code Z}.
 */
public final class UtcDateTime {

    private UtcDateTime() {
    }

    public static String format(LocalDateTime value) {
        return value == null ? null : value.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME) + "Z";
    }

    public static LocalDateTime parse(String text) {
        if (text == null) {
            return null;
        }
        TemporalAccessor parsed = DateTimeFormatter.ISO_DATE_TIME.parse(text);
        if (parsed.isSupported(ChronoField.OFFSET_SECONDS)) {
            return OffsetDateTime.from(parsed).withOffsetSameInstant(ZoneOffset.UTC).toLocalDateTime();
        }
        return LocalDateTime.from(parsed);
    }

    public static final class Serializer extends StdSerializer<LocalDateTime> {

        public Serializer() {
            super(LocalDateTime.class);
        }

        @Override
        public void serialize(LocalDateTime value, JsonGenerator generator, SerializerProvider provider) throws IOException {
            generator.writeString(format(value));
        }
    }

    public static final class Deserializer extends StdDeserializer<LocalDateTime> {

        public Deserializer() {
            super(LocalDateTime.class);
        }

        @Override
        public LocalDateTime deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            return parse(parser.getValueAsString());
        }
    }
}
`,
    ),
    source(
      ctx,
      'JacksonCustomizer',
      [
        'com.fasterxml.jackson.databind.ObjectMapper',
        'com.fasterxml.jackson.databind.module.SimpleModule',
        'io.quarkus.jackson.ObjectMapperCustomizer',
        'jakarta.inject.Singleton',
        'java.time.LocalDateTime',
      ],
      `
/**
 * Registra o formato de datas do {@link UtcDateTime} no ObjectMapper usado pelos resources e
 * pelos clients.
 */
@Singleton
public class JacksonCustomizer implements ObjectMapperCustomizer {

    /** Aplicado por último, depois do módulo de datas que o Quarkus registra, para prevalecer sobre ele. */
    @Override
    public int priority() {
        return MINIMUM_PRIORITY;
    }

    @Override
    public void customize(ObjectMapper mapper) {
        SimpleModule module = new SimpleModule("scaffbuilder-utc-date-time");
        module.addSerializer(LocalDateTime.class, new UtcDateTime.Serializer());
        module.addDeserializer(LocalDateTime.class, new UtcDateTime.Deserializer());
        mapper.registerModule(module);
    }
}
`,
    ),
    source(
      ctx,
      'OutputValidator',
      ['io.quarkus.runtime.LaunchMode', 'jakarta.enterprise.context.ApplicationScoped', 'jakarta.inject.Inject', 'jakarta.validation.ConstraintViolation', 'jakarta.validation.Validator', 'java.util.Set'],
      `
/**
 * Valida a resposta da principal só em dev e teste, para pegar erro de mapeamento sem custo em
 * produção (D36).
 */
@ApplicationScoped
public class OutputValidator {

    @Inject
    Validator validator;

    public <T> T check(T body) {
        if (body != null && LaunchMode.current().isDevOrTest()) {
            Set<ConstraintViolation<T>> violations = validator.validate(body);
            if (!violations.isEmpty()) {
                throw new IllegalStateException("A resposta não segue o contrato da principal: " + violations);
            }
        }
        return body;
    }
}
`,
    ),
  ];

  if (ctx.clients.some((c) => c.plan.settings.validateResponses)) {
    files.push(
      source(
        ctx,
        'ResponseValidator',
        ['jakarta.enterprise.context.ApplicationScoped', 'jakarta.inject.Inject', 'jakarta.validation.ConstraintViolation', 'jakarta.validation.Validator', 'java.util.Set'],
        `
/**
 * Valida respostas das secundárias que têm a opção ligada (D36). Uma resposta inválida é um erro
 * daquela secundária (D42).
 */
@ApplicationScoped
public class ResponseValidator {

    @Inject
    Validator validator;

    public <T> T check(T response, int status, String api) {
        if (response != null) {
            Set<ConstraintViolation<T>> violations = validator.validate(response);
            if (!violations.isEmpty()) {
                throw ApiException.of(status, "Falha ao chamar um serviço do qual esta API depende.",
                        new IllegalStateException("Resposta inválida de " + api + ": " + violations));
            }
        }
        return response;
    }
}
`,
      ),
    );
  }

  if (ctx.principalOidc) {
    files.push(
      source(
        ctx,
        'Scopes',
        ['io.quarkus.security.identity.SecurityIdentity', 'jakarta.enterprise.context.ApplicationScoped', 'jakarta.inject.Inject', 'java.util.Set'],
        `
/**
 * Confere os escopos do token (D12, D13): basta uma das alternativas, e cada alternativa exige
 * todos os seus escopos. {@code consent:*} aceita qualquer valor depois de {@code consent:}.
 */
@ApplicationScoped
public class Scopes {

    @Inject
    SecurityIdentity identity;

    public void require(String[]... alternatives) {
        Set<String> roles = identity.getRoles();
        for (String[] scopes : alternatives) {
            if (hasAll(roles, scopes)) {
                return;
            }
        }
        throw ApiException.of(403, "O token não tem os escopos exigidos por esta operação.", null);
    }

    private static boolean hasAll(Set<String> roles, String[] scopes) {
        for (String scope : scopes) {
            boolean found = scope.endsWith(":*")
                    ? roles.stream().anyMatch(role -> role.startsWith(scope.substring(0, scope.length() - 1)))
                    : roles.contains(scope);
            if (!found) {
                return false;
            }
        }
        return true;
    }
}
`,
      ),
    );
  }
  return files;
}
