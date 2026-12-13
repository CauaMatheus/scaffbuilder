// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.dto.server.saude;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "VerificarSaudeResponse200Status", enumeration = {"UP", "DOWN"})
public enum VerificarSaudeResponse200Status {
    UP("UP"),
    DOWN("DOWN");

    private final String value;

    VerificarSaudeResponse200Status(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    /** Valor fora do enum é rejeitado (D42). */
    @JsonCreator
    public static VerificarSaudeResponse200Status fromValue(String value) {
        for (VerificarSaudeResponse200Status item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Valor fora do enum VerificarSaudeResponse200Status: " + value);
    }

    /** Usado pelo JAX-RS para converter parâmetros. */
    public static VerificarSaudeResponse200Status fromString(String value) {
        return fromValue(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
