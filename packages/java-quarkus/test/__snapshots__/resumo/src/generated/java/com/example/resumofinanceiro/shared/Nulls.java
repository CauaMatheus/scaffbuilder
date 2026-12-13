// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import java.util.List;
import java.util.function.Function;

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
