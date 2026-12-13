// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.common.transactions_transactionscurrent;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "EnumCompletedAuthorisedPaymentIndicator",
    description = """
        Indicador da transação:\s
          - Transação efetivada: a transação atinge esse status quando o `transactionId` torna-se imutável;
          - Lançamento futuro: a transação será efetivada em momento futuro, ou seja, o `transactionId` pode mudar;
          - Transação processando: a transação está em processamento, ou seja, o `transactionId` pode mudar.
        """,
    enumeration = {"TRANSACAO_EFETIVADA", "LANCAMENTO_FUTURO", "TRANSACAO_PROCESSANDO"},
    example = "TRANSACAO_EFETIVADA"
)
public enum EnumCompletedAuthorisedPaymentIndicator {
    TRANSACAO_EFETIVADA("TRANSACAO_EFETIVADA"),
    LANCAMENTO_FUTURO("LANCAMENTO_FUTURO"),
    TRANSACAO_PROCESSANDO("TRANSACAO_PROCESSANDO");

    private final String value;

    EnumCompletedAuthorisedPaymentIndicator(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    /** Valor fora do enum é rejeitado (D42). */
    @JsonCreator
    public static EnumCompletedAuthorisedPaymentIndicator fromValue(String value) {
        for (EnumCompletedAuthorisedPaymentIndicator item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Valor fora do enum EnumCompletedAuthorisedPaymentIndicator: " + value);
    }

    /** Usado pelo JAX-RS para converter parâmetros. */
    public static EnumCompletedAuthorisedPaymentIndicator fromString(String value) {
        return fromValue(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
