// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.common.transactions_transactionscurrent;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "EnumPartiePersonType",
    description = """
        Identificação do Tipo de Pessoa da pessoa envolvida na transação.  \s
        Pessoa Natural - Informar CPF no campo “partieCnpjCpf”.  \s
        Pessoa Jurídica - Informar CNPJ no campo “partieCnpjCpf”.
        """,
    enumeration = {"PESSOA_NATURAL", "PESSOA_JURIDICA"},
    example = "PESSOA_NATURAL"
)
public enum EnumPartiePersonType {
    PESSOA_NATURAL("PESSOA_NATURAL"),
    PESSOA_JURIDICA("PESSOA_JURIDICA");

    private final String value;

    EnumPartiePersonType(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    /** Valor fora do enum é rejeitado (D42). */
    @JsonCreator
    public static EnumPartiePersonType fromValue(String value) {
        for (EnumPartiePersonType item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Valor fora do enum EnumPartiePersonType: " + value);
    }

    /** Usado pelo JAX-RS para converter parâmetros. */
    public static EnumPartiePersonType fromString(String value) {
        return fromValue(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
