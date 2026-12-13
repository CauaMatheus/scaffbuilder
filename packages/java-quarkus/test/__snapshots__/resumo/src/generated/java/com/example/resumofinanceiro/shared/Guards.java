// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import java.math.BigDecimal;
import java.util.Objects;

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
