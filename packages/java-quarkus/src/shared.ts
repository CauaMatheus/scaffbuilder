// Infraestrutura compartilhada do projeto gerado (pacote `shared`, D21): só código fixo,
// que não depende das specs. O envelope de erro, que depende da spec, fica em errors.ts.

import type { GeneratedFile } from '@scaffbuilder/core';
import type { JavaContext } from './context.ts';
import { GENERATED_HEADER, javaPath } from './java.ts';
import { streamingPlan } from './streaming.ts';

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

    /** Valor da requisição que uma transformação não conseguiu converter (D10). */
    public static ApiException invalidInput(RuntimeException error) {
        return of(400, "Um valor da requisição não pôde ser convertido.", error);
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
      ['io.quarkus.runtime.LaunchMode', 'jakarta.enterprise.context.ApplicationScoped', 'jakarta.inject.Inject', 'jakarta.validation.ConstraintViolation', 'jakarta.validation.Validator', 'java.util.Set', 'java.util.stream.Collectors'],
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
        return checkExcept(body, null);
    }

    /**
     * Como {@link #check}, sem olhar a lista em {@code streamed} (ex.: {@code "itens"}): com
     * streaming ela chega vazia ao corpo, e os itens já foram validados um a um (D30).
     */
    public <T> T checkExcept(T body, String streamed) {
        if (body != null && LaunchMode.current().isDevOrTest()) {
            Set<ConstraintViolation<T>> violations = validator.validate(body).stream()
                    .filter(v -> streamed == null || !v.getPropertyPath().toString().startsWith(streamed))
                    .collect(Collectors.toSet());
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
        ['jakarta.enterprise.context.ApplicationScoped', 'jakarta.inject.Inject', 'jakarta.validation.ConstraintViolation', 'jakarta.validation.Validator', 'java.util.Set', 'java.util.stream.Collectors'],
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
        return checkExcept(response, status, api, null);
    }

    /** Como {@link #check}, sem olhar a lista lida em streaming, que não fica na resposta (D30). */
    public <T> T checkExcept(T response, int status, String api, String streamed) {
        if (response != null) {
            Set<ConstraintViolation<T>> violations = validator.validate(response).stream()
                    .filter(v -> streamed == null || !v.getPropertyPath().toString().startsWith(streamed))
                    .collect(Collectors.toSet());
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

  if (ctx.groups.some((g) => g.endpoints.some((e) => streamingPlan(ctx, e)))) files.push(jsonStreams(ctx));
  if (ctx.usedShared.has('Transforms') || ctx.groups.some((g) => g.endpoints.some((e) => e.implemented && e.flow.transforms.length > 0))) {
    files.push(transformsClass(ctx));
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

/** Leitura e escrita de JSON item a item, para a resposta com streaming (D30). */
function jsonStreams(ctx: JavaContext): GeneratedFile {
  return source(
    ctx,
    'JsonStreams',
    [
      'com.fasterxml.jackson.core.JsonGenerator',
      'com.fasterxml.jackson.core.JsonParser',
      'com.fasterxml.jackson.core.JsonToken',
      'com.fasterxml.jackson.databind.JsonNode',
      'com.fasterxml.jackson.databind.ObjectMapper',
      'com.fasterxml.jackson.databind.node.ObjectNode',
      'jakarta.enterprise.context.ApplicationScoped',
      'jakarta.inject.Inject',
      'java.io.IOException',
      'java.io.InputStream',
      'java.io.OutputStream',
      'java.io.UncheckedIOException',
      'java.util.Iterator',
      'java.util.Map',
      'java.util.function.Consumer',
      'java.util.function.Function',
    ],
    `
/**
 * Lê uma lista da resposta de uma secundária e escreve a lista da resposta da principal item a
 * item, sem montar nenhuma das duas em memória (D30). Usa o ObjectMapper do Quarkus, com as
 * mesmas regras de datas (D24) e de campos nulos da resposta comum.
 */
@ApplicationScoped
public class JsonStreams {

    @Inject
    ObjectMapper mapper;

    /**
     * Leitor do corpo de uma secundária. {@code path} é o caminho da lista dentro do corpo; erros
     * de leitura (conexão, JSON inválido, valor fora do enum) passam por {@code errors}, como numa
     * chamada comum (D23). Um corpo {@code null} (chamada que não aconteceu) não tem itens.
     */
    public Reader reader(InputStream body, Function<RuntimeException, ApiException> errors, String... path) {
        return new Reader(body, errors, path);
    }

    /** Escritor do corpo da principal, já aberto até a lista em {@code path}. */
    public Writer writer(OutputStream output, String... path) {
        try {
            JsonGenerator generator = mapper.getFactory().createGenerator(output);
            // Se algo falhar no meio, o JSON fica incompleto de propósito: nada fecha a lista sozinho.
            generator.disable(JsonGenerator.Feature.AUTO_CLOSE_JSON_CONTENT);
            generator.disable(JsonGenerator.Feature.AUTO_CLOSE_TARGET);
            return new Writer(generator, path);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public final class Reader implements AutoCloseable {

        private final InputStream body;
        private final Function<RuntimeException, ApiException> errors;
        private final String[] path;
        private ObjectNode rest;

        private Reader(InputStream body, Function<RuntimeException, ApiException> errors, String[] path) {
            this.body = body;
            this.errors = errors;
            this.path = path;
        }

        /** Lê o corpo inteiro: entrega cada item da lista e guarda os outros campos para {@link #rest}. */
        public <T> void forEach(Class<T> type, Consumer<T> each) {
            if (body == null) {
                return;
            }
            try {
                JsonParser parser = mapper.getFactory().createParser(body);
                if (parser.nextToken() == JsonToken.START_OBJECT) {
                    rest = readObject(parser, 0, type, each);
                }
            } catch (ItemFailure e) {
                throw e.unwrap();
            } catch (ApiException e) {
                throw e;
            } catch (IOException e) {
                throw errors.apply(new UncheckedIOException(e));
            } catch (RuntimeException e) {
                throw errors.apply(e);
            }
        }

        /** O corpo sem a lista, depois de {@link #forEach}; {@code null} se não houve corpo. */
        public <R> R rest(Class<R> type) {
            if (rest == null) {
                return null;
            }
            try {
                return mapper.treeToValue(rest, type);
            } catch (IOException e) {
                throw errors.apply(new UncheckedIOException(e));
            } catch (RuntimeException e) {
                throw errors.apply(e);
            }
        }

        private <T> ObjectNode readObject(JsonParser parser, int depth, Class<T> type, Consumer<T> each) throws IOException {
            ObjectNode node = mapper.createObjectNode();
            while (parser.nextToken() == JsonToken.FIELD_NAME) {
                String name = parser.currentName();
                JsonToken token = parser.nextToken();
                if (depth < path.length && name.equals(path[depth])) {
                    if (depth == path.length - 1 && token == JsonToken.START_ARRAY) {
                        while (parser.nextToken() != JsonToken.END_ARRAY) {
                            T item = mapper.readValue(parser, type);
                            try {
                                each.accept(item);
                            } catch (RuntimeException e) {
                                // Falha do mapeamento ou do hook, não da secundária: segue como está.
                                throw new ItemFailure(e);
                            }
                        }
                        continue;
                    }
                    if (token == JsonToken.START_OBJECT) {
                        node.set(name, readObject(parser, depth + 1, type, each));
                        continue;
                    }
                }
                node.set(name, mapper.readTree(parser));
            }
            return node;
        }

        @Override
        public void close() {
            if (body != null) {
                try {
                    body.close();
                } catch (IOException e) {
                    // A resposta já foi lida (ou a requisição falhou por outro motivo).
                }
            }
        }
    }

    /** Embrulha a falha de um item para ela não ser tratada como erro da secundária. */
    private static final class ItemFailure extends RuntimeException {

        ItemFailure(RuntimeException cause) {
            super(cause);
        }

        RuntimeException unwrap() {
            return (RuntimeException) getCause();
        }
    }

    public final class Writer implements AutoCloseable {

        private final JsonGenerator generator;
        private final String[] path;

        private Writer(JsonGenerator generator, String[] path) throws IOException {
            this.generator = generator;
            this.path = path;
            for (String field : path) {
                generator.writeStartObject();
                generator.writeFieldName(field);
            }
            generator.writeStartArray();
        }

        public void write(Object item) {
            try {
                generator.writeObject(item);
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }

        /**
         * Fecha a lista e escreve o resto do corpo depois dela (D30): os campos de {@code body}
         * fora do caminho da lista, do objeto mais interno para fora.
         */
        public void finish(Object body) {
            try {
                generator.writeEndArray();
                JsonNode tree = body == null ? mapper.createObjectNode() : mapper.valueToTree(body);
                for (int depth = path.length - 1; depth >= 0; depth--) {
                    JsonNode level = tree;
                    for (int i = 0; i < depth; i++) {
                        level = level.path(path[i]);
                    }
                    for (Iterator<Map.Entry<String, JsonNode>> it = level.properties().iterator(); it.hasNext(); ) {
                        Map.Entry<String, JsonNode> field = it.next();
                        if (!field.getKey().equals(path[depth])) {
                            generator.writeFieldName(field.getKey());
                            generator.writeTree(field.getValue());
                        }
                    }
                    generator.writeEndObject();
                }
                generator.flush();
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }

        @Override
        public void close() {
            // Nada a fechar: a saída é do Quarkus, e um corpo incompleto deve continuar incompleto.
        }
    }
}
`,
  );
}

/** Funções do catálogo de transformações (D10) que precisam de mais que uma expressão. */
function transformsClass(ctx: JavaContext): GeneratedFile {
  return source(
    ctx,
    'Transforms',
    [
      'java.math.BigDecimal',
      'java.math.RoundingMode',
      'java.time.format.DateTimeFormatter',
      'java.time.temporal.TemporalAccessor',
      'java.util.Map',
      'java.util.Objects',
      'java.util.StringJoiner',
      'java.util.concurrent.ConcurrentHashMap',
      'java.util.function.Function',
    ],
    `
/**
 * Funções do catálogo de transformações (D10). Todas aceitam {@code null}: entrada nula dá saída
 * nula (a não ser em "Valor padrão" e "Primeiro não nulo", que existem para isso).
 */
public final class Transforms {

    private static final Map<String, DateTimeFormatter> FORMATTERS = new ConcurrentHashMap<>();

    private Transforms() {
    }

    /**
     * Converte um valor que pode não servir (texto para número, data, UUID…). A falha vira o erro
     * de quem mandou o dado: a tabela de erros da secundária (D23) ou 400 para a requisição.
     */
    public static <T, R> R convert(T value, Function<T, R> conversion, Function<RuntimeException, ApiException> failure) {
        if (value == null) {
            return null;
        }
        try {
            return conversion.apply(value);
        } catch (ApiException e) {
            throw e;
        } catch (RuntimeException e) {
            throw failure.apply(e);
        }
    }

    /** Só {@code true} e {@code false} (sem diferenciar maiúsculas); o resto é erro. */
    public static Boolean parseBoolean(String value) {
        String text = value.trim();
        if (text.equalsIgnoreCase("true")) {
            return Boolean.TRUE;
        }
        if (text.equalsIgnoreCase("false")) {
            return Boolean.FALSE;
        }
        throw new IllegalArgumentException("Não é booleano: " + value);
    }

    /** Número com {@code decimals} casas, sem notação científica. */
    public static String formatNumber(BigDecimal value, int decimals, RoundingMode rounding) {
        return value == null ? null : value.setScale(decimals, rounding).toPlainString();
    }

    /** Data ou data/hora (em UTC, D24) no padrão do {@link DateTimeFormatter}. */
    public static String formatDate(TemporalAccessor value, String pattern) {
        return value == null ? null : FORMATTERS.computeIfAbsent(pattern, DateTimeFormatter::ofPattern).format(value);
    }

    /** Junta os textos não nulos com o separador; tudo nulo dá {@code null}. */
    public static String concat(String separator, String... parts) {
        StringJoiner joiner = new StringJoiner(separator);
        boolean any = false;
        for (String part : parts) {
            if (part != null) {
                joiner.add(part);
                any = true;
            }
        }
        return any ? joiner.toString() : null;
    }

    /** O primeiro valor não nulo, ou {@code null}. */
    @SafeVarargs
    public static <T> T firstNonNull(T... values) {
        for (T value : values) {
            if (Objects.nonNull(value)) {
                return value;
            }
        }
        return null;
    }
}
`,
  );
}
