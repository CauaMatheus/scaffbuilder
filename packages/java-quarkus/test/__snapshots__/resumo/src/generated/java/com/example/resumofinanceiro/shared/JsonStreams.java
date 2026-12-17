// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.util.Iterator;
import java.util.Map;
import java.util.function.Consumer;
import java.util.function.Function;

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
