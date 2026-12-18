// Shared infrastructure of the generated project (`shared` package, D21): fixed code only,
// independent of the specs. The error envelope, which depends on the spec, lives in errors.ts.

import type { GeneratedFile } from '@scaffbuilder/core';
import { SHARED_CLASS_NAMES, type JavaContext, type SharedClass } from './context.ts';
import { GENERATED_HEADER, javaPath } from './java.ts';
import { streamingPlan } from './streaming.ts';

/**
 * A class of `shared`, in its subpackage (D52). The other `shared` classes it names that live in
 * another subpackage are imported here.
 */
function source(ctx: JavaContext, name: SharedClass, imports: string[], body: string): GeneratedFile {
  const pkg = ctx.shared(name).pkg;
  const siblings = SHARED_CLASS_NAMES.filter((other) => other !== name && ctx.shared(other).pkg !== pkg && new RegExp(`\\b${other}\\b`).test(body));
  const all = [...imports, ...siblings.map((other) => ctx.shared(other).fqn)];
  const importBlock = all.length > 0 ? `${[...all].sort().map((i) => `import ${i};`).join('\n')}\n\n` : '';
  return { path: javaPath('generated', pkg, name), content: `${GENERATED_HEADER}\npackage ${pkg};\n\n${importBlock}${body.trim()}\n` };
}

export function sharedFiles(ctx: JavaContext): GeneratedFile[] {
  const files: GeneratedFile[] = [
    source(
      ctx,
      'ApiException',
      ['jakarta.ws.rs.core.Response'],
      `
/**
 * Error that becomes an error response of the main API, in the spec's envelope (D23).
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

    /** Error whose code and title come from the HTTP status. */
    public static ApiException of(int status, String detail, Throwable cause) {
        Response.Status known = Response.Status.fromStatusCode(status);
        String title = known != null ? known.getReasonPhrase() : "HTTP " + status;
        String code = known != null ? known.name() : "HTTP_" + status;
        return new ApiException(status, code, title, detail, cause);
    }

    /** Operation without a flow in scaffbuilder (D11). */
    public static ApiException notImplemented(String operation) {
        return of(501, "Operation " + operation + " is not implemented yet.", null);
    }

    /** Request value that a transform could not convert (D10). */
    public static ApiException invalidInput(RuntimeException error) {
        return of(400, "A request value could not be converted.", error);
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
 * Turns {@link ApiException} into the error response of the main API's spec (D23).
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
 * A call to a secondary API, for the hooks (D4).
 *
 * @param operation operation of the main API where the call happens
 * @param call id of the call in the flow (call-1, call-2…)
 * @param api code name of the called API
 * @param apiOperation called operation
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
 * Runs the calls to the secondary APIs.
 */
public final class Calls {

    private Calls() {
    }

    /**
     * Runs the call. HTTP errors already arrive as {@link ApiException}, translated by the API's
     * table (D23); connection failures, timeouts and unreadable responses go through {@code translate}.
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

    /** Was the failure a timeout? */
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
 * Safe navigation: a field missing along the path yields {@code null}, not an exception.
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
 * Operators of the call guards (D9).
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
 * Tasks on virtual threads that finish together: {@link #join()} waits for all of them and, on
 * the first failure, cancels the others and rethrows the error (D16). The request context (CDI,
 * security) goes along with each task.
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

    /** Whether some task has already failed. */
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
                throw new IllegalStateException("Interrupted while waiting for the parallel calls", e);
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
 * Parallel calls (D16): keeps the order, honors the concurrency limit and cancels the rest on
 * the first failure.
 */
@ApplicationScoped
public class Parallel {

    @Inject
    ThreadContext threadContext;

    public Tasks tasks() {
        return new Tasks(threadContext);
    }

    /**
     * Applies {@code fn} to each item, with at most {@code limit} items at a time. Only
     * {@code limit} tasks exist at once, so memory does not grow with the size of the list.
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
 * Data of the Context node (D7) for one request.
 *
 * @param requestUri full URI of the received request
 * @param now date and time of the request, in UTC
 * @param scopes values of the token's parameterized scopes, by parameter ({@code consentId})
 */
public record RequestContext(String requestUri, LocalDateTime now, Map<String, String> scopes) {

    /** Value of a parameterized scope: with {@code consent:urn:abc} in the token, {@code scope("consentId")} is {@code urn:abc}. */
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
 * Builds the {@link RequestContext} of each request.
 */
@ApplicationScoped
public class RequestContexts {

    @Inject
    Instance<SecurityIdentity> identity;

    /**
     * @param scopeBases for each scope parameter ({@code consentId}), the scope's base in the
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
        // No fraction of a second: common date-time patterns (such as Open Finance's) don't accept it.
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
 * {@code date-time} as {@link LocalDateTime} in UTC (D24): on read, any offset becomes UTC; on
 * write, the value comes out with {@code Z}.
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
        'com.fasterxml.jackson.databind.DeserializationFeature',
        'com.fasterxml.jackson.databind.ObjectMapper',
        'com.fasterxml.jackson.databind.module.SimpleModule',
        'io.quarkus.jackson.ObjectMapperCustomizer',
        'jakarta.inject.Singleton',
        'java.time.LocalDateTime',
      ],
      `
/**
 * Adjusts the ObjectMapper used by the resources and the clients: the {@link UtcDateTime} date
 * format (D24), and enums read only by their values (D42).
 */
@Singleton
public class JacksonCustomizer implements ObjectMapperCustomizer {

    /** Applied last, after the date module Quarkus registers, so it takes precedence over it. */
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
        // Without this, a plain enum also accepts its constant's index (0, "1") as a value.
        mapper.enable(DeserializationFeature.FAIL_ON_NUMBERS_FOR_ENUMS);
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
 * Validates the main API's response only in dev and test, to catch mapping errors at no cost in
 * production (D36).
 */
@ApplicationScoped
public class OutputValidator {

    @Inject
    Validator validator;

    public <T> T check(T body) {
        return checkExcept(body, null);
    }

    /**
     * Like {@link #check}, ignoring the list at {@code streamed} (e.g. {@code "items"}): with
     * streaming it reaches the body empty, and the items were already validated one by one (D30).
     */
    public <T> T checkExcept(T body, String streamed) {
        if (body != null && LaunchMode.current().isDevOrTest()) {
            Set<ConstraintViolation<T>> violations = validator.validate(body).stream()
                    .filter(v -> streamed == null || !v.getPropertyPath().toString().startsWith(streamed))
                    .collect(Collectors.toSet());
            if (!violations.isEmpty()) {
                throw new IllegalStateException("The response does not follow the main API contract: " + violations);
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
 * Validates the responses of the secondary APIs that have the option on (D36). An invalid
 * response is an error of that secondary API (D42).
 */
@ApplicationScoped
public class ResponseValidator {

    @Inject
    Validator validator;

    public <T> T check(T response, int status, String api) {
        return checkExcept(response, status, api, null);
    }

    /** Like {@link #check}, ignoring the list read by streaming, which is not kept in the response (D30). */
    public <T> T checkExcept(T response, int status, String api, String streamed) {
        if (response != null) {
            Set<ConstraintViolation<T>> violations = validator.validate(response).stream()
                    .filter(v -> streamed == null || !v.getPropertyPath().toString().startsWith(streamed))
                    .collect(Collectors.toSet());
            if (!violations.isEmpty()) {
                throw ApiException.of(status, "Failed to call a service this API depends on.",
                        new IllegalStateException("Invalid response from " + api + ": " + violations));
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
 * Checks the token's scopes (D12, D13): one of the alternatives is enough, and each alternative
 * requires all of its scopes. {@code consent:*} accepts any value after {@code consent:}.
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
        throw ApiException.of(403, "The token does not have the scopes this operation requires.", null);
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

/** Item-by-item JSON reading and writing, for the streamed response (D30). */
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
 * Reads a list from a secondary API's response and writes the list of the main API's response
 * item by item, without building either one in memory (D30). Uses Quarkus's ObjectMapper, with
 * the same date (D24) and null-field rules as a regular response.
 */
@ApplicationScoped
public class JsonStreams {

    @Inject
    ObjectMapper mapper;

    /**
     * Reader of a secondary API's body. {@code path} is the path of the list inside the body; read
     * errors (connection, invalid JSON, value outside the enum) go through {@code errors}, as in a
     * regular call (D23). A {@code null} body (a call that did not happen) has no items.
     */
    public Reader reader(InputStream body, Function<RuntimeException, ApiException> errors, String... path) {
        return new Reader(body, errors, path);
    }

    /** Writer of the main API's body, already opened up to the list at {@code path}. */
    public Writer writer(OutputStream output, String... path) {
        try {
            JsonGenerator generator = mapper.getFactory().createGenerator(output);
            // If something fails midway, the JSON stays incomplete on purpose: nothing closes the list by itself.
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

        /** Reads the whole body: hands over each item of the list and keeps the other fields for {@link #rest}. */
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

        /** The body without the list, after {@link #forEach}; {@code null} if there was no body. */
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
                                // Failure of the mapping or the hook, not of the secondary API: propagate it as is.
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
                    // The response was already read (or the request failed for another reason).
                }
            }
        }
    }

    /** Wraps an item's failure so it is not treated as an error of the secondary API. */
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
         * Closes the list and writes the rest of the body after it (D30): the fields of
         * {@code body} outside the list's path, from the innermost object outwards.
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
            // Nothing to close: the output belongs to Quarkus, and an incomplete body must stay incomplete.
        }
    }
}
`,
  );
}

/** Functions of the transform catalog (D10) that need more than one expression. */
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
 * Functions of the transform catalog (D10). All of them accept {@code null}: a null input gives a
 * null output (except for "default" and "coalesce", which exist for that).
 */
public final class Transforms {

    private static final Map<String, DateTimeFormatter> FORMATTERS = new ConcurrentHashMap<>();

    private Transforms() {
    }

    /**
     * Converts a value that may not fit (text to number, date, UUID…). A failure becomes the error
     * of whoever sent the data: the secondary API's error table (D23), or 400 for the request.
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

    /** Only {@code true} and {@code false} (case-insensitive); anything else is an error. */
    public static Boolean parseBoolean(String value) {
        String text = value.trim();
        if (text.equalsIgnoreCase("true")) {
            return Boolean.TRUE;
        }
        if (text.equalsIgnoreCase("false")) {
            return Boolean.FALSE;
        }
        throw new IllegalArgumentException("Not a boolean: " + value);
    }

    /** Number with {@code decimals} decimal places, without scientific notation. */
    public static String formatNumber(BigDecimal value, int decimals, RoundingMode rounding) {
        return value == null ? null : value.setScale(decimals, rounding).toPlainString();
    }

    /** Date or date-time (in UTC, D24) in a {@link DateTimeFormatter} pattern. */
    public static String formatDate(TemporalAccessor value, String pattern) {
        return value == null ? null : FORMATTERS.computeIfAbsent(pattern, DateTimeFormatter::ofPattern).format(value);
    }

    /** Joins the non-null texts with the separator; all null gives {@code null}. */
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

    /** The first non-null value, or {@code null}. */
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
