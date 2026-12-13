// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.common.transactions_transactionscurrent;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "EnumCreditDebitIndicator",
    description = """
        Indicador do tipo de lançamento:\s
        Débito (no extrato) Em um extrato bancário, os débitos, marcados com a letra “D” ao lado do valor registrado, informam as saídas de dinheiro na conta-corrente.
        Crédito (no extrato) Em um extrato bancário, os créditos, marcados com a letra “C” ao lado do valor registrado, informam as entradas de dinheiro na conta-corrente.
        """,
    enumeration = {"CREDITO", "DEBITO"},
    example = "DEBITO"
)
public enum EnumCreditDebitIndicator {
    CREDITO("CREDITO"),
    DEBITO("DEBITO");

    private final String value;

    EnumCreditDebitIndicator(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    /** Valor fora do enum é rejeitado (D42). */
    @JsonCreator
    public static EnumCreditDebitIndicator fromValue(String value) {
        for (EnumCreditDebitIndicator item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Valor fora do enum EnumCreditDebitIndicator: " + value);
    }

    /** Usado pelo JAX-RS para converter parâmetros. */
    public static EnumCreditDebitIndicator fromString(String value) {
        return fromValue(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
