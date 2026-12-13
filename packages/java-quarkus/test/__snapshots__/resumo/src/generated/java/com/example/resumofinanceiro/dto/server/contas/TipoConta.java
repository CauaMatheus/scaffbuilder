// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.dto.server.contas;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "TipoConta", enumeration = {"CONTA_CORRENTE", "CONTA_POUPANCA", "CONTA_PAGAMENTO"})
public enum TipoConta {
    CONTA_CORRENTE("CONTA_CORRENTE"),
    CONTA_POUPANCA("CONTA_POUPANCA"),
    CONTA_PAGAMENTO("CONTA_PAGAMENTO");

    private final String value;

    TipoConta(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    /** Valor fora do enum é rejeitado (D42). */
    @JsonCreator
    public static TipoConta fromValue(String value) {
        for (TipoConta item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Valor fora do enum TipoConta: " + value);
    }

    /** Usado pelo JAX-RS para converter parâmetros. */
    public static TipoConta fromString(String value) {
        return fromValue(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
