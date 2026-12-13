// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.dto.server.casos;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "Response", enumeration = {"sim", "não", "1 dia"})
public enum ResponseEnum {
    SIM("sim"),
    NAO("não"),
    VALUE_1_DIA("1 dia");

    private final String value;

    ResponseEnum(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    /** Valor fora do enum é rejeitado (D42). */
    @JsonCreator
    public static ResponseEnum fromValue(String value) {
        for (ResponseEnum item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Valor fora do enum ResponseEnum: " + value);
    }

    /** Usado pelo JAX-RS para converter parâmetros. */
    public static ResponseEnum fromString(String value) {
        return fromValue(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
