// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.dto.clients.corebancario;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum CoreBancarioTipoConta {
    CORRENTE("CORRENTE"),
    POUPANCA("POUPANCA"),
    PAGAMENTO("PAGAMENTO");

    private final String value;

    CoreBancarioTipoConta(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    /** Valor fora do enum é rejeitado (D42). */
    @JsonCreator
    public static CoreBancarioTipoConta fromValue(String value) {
        for (CoreBancarioTipoConta item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Valor fora do enum CoreBancarioTipoConta: " + value);
    }

    /** Usado pelo JAX-RS para converter parâmetros. */
    public static CoreBancarioTipoConta fromString(String value) {
        return fromValue(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
