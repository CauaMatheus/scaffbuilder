// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.dto.server.casos;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "TransformacoesSituacao", enumeration = {"SIM", "NAO", "UM_DIA"})
public enum TransformacoesSituacao {
    SIM("SIM"),
    NAO("NAO"),
    UM_DIA("UM_DIA");

    private final String value;

    TransformacoesSituacao(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    /** Valor fora do enum é rejeitado (D42). */
    @JsonCreator
    public static TransformacoesSituacao fromValue(String value) {
        for (TransformacoesSituacao item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Valor fora do enum TransformacoesSituacao: " + value);
    }

    /** Usado pelo JAX-RS para converter parâmetros. */
    public static TransformacoesSituacao fromString(String value) {
        return fromValue(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
