// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAccessor;
import java.util.Map;
import java.util.Objects;
import java.util.StringJoiner;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;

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
