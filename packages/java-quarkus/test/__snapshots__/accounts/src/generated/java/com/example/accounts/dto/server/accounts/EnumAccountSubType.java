// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.accounts;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "EnumAccountSubType",
    description = """
        Subtipo de conta (vide Enum):\s
        Conta individual - possui um único titular
        Conta conjunta simples - onde as movimentações financeiras só podem serem realizadas mediante autorização de TODOS os correntistas da conta.
        Conta conjunta solidária - é a modalidade cujos titulares podem realizar movimentações de forma isolada, isto é, sem que seja necessária a autorização dos demais titulares
        """,
    enumeration = {"INDIVIDUAL", "CONJUNTA_SIMPLES", "CONJUNTA_SOLIDARIA"},
    example = "INDIVIDUAL"
)
public enum EnumAccountSubType {
    INDIVIDUAL("INDIVIDUAL"),
    CONJUNTA_SIMPLES("CONJUNTA_SIMPLES"),
    CONJUNTA_SOLIDARIA("CONJUNTA_SOLIDARIA");

    private final String value;

    EnumAccountSubType(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    /** Valor fora do enum é rejeitado (D42). */
    @JsonCreator
    public static EnumAccountSubType fromValue(String value) {
        for (EnumAccountSubType item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Valor fora do enum EnumAccountSubType: " + value);
    }

    /** Usado pelo JAX-RS para converter parâmetros. */
    public static EnumAccountSubType fromString(String value) {
        return fromValue(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
