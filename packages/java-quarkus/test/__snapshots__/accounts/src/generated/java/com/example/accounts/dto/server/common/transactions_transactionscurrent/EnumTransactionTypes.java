// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.common.transactions_transactionscurrent;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "EnumTransactionTypes",
    description = """
        O campo deve classificar a transação em um dos tipos descritos.\s
        O transmissor deve classificar as transações disponíveis associando-a a um dos itens do Enum listado neste campo.\s
        A opção OUTROS só deve ser utilizada para os casos em que de fato a transação compartilhada não possa ser classificada como um dos itens deste Enum.\s
        Por exemplo no caso de recebimento de pensão alimentícia.
        """,
    enumeration = {
        "TED",
        "DOC",
        "PIX",
        "TRANSFERENCIA_MESMA_INSTITUICAO",
        "BOLETO",
        "CONVENIO_ARRECADACAO",
        "PACOTE_TARIFA_SERVICOS",
        "TARIFA_SERVICOS_AVULSOS",
        "FOLHA_PAGAMENTO",
        "DEPOSITO",
        "SAQUE",
        "CARTAO",
        "ENCARGOS_JUROS_CHEQUE_ESPECIAL",
        "RENDIMENTO_APLIC_FINANCEIRA",
        "PORTABILIDADE_SALARIO",
        "APLICACAO_FINANCEIRA",
        "RESGATE_APLIC_FINANCEIRA",
        "OPERACAO_CREDITO",
        "TRANSFERENCIA_SALDO_RESERVADO",
        "OUTROS"
    },
    example = "PIX"
)
public enum EnumTransactionTypes {
    TED("TED"),
    DOC("DOC"),
    PIX("PIX"),
    TRANSFERENCIA_MESMA_INSTITUICAO("TRANSFERENCIA_MESMA_INSTITUICAO"),
    BOLETO("BOLETO"),
    CONVENIO_ARRECADACAO("CONVENIO_ARRECADACAO"),
    PACOTE_TARIFA_SERVICOS("PACOTE_TARIFA_SERVICOS"),
    TARIFA_SERVICOS_AVULSOS("TARIFA_SERVICOS_AVULSOS"),
    FOLHA_PAGAMENTO("FOLHA_PAGAMENTO"),
    DEPOSITO("DEPOSITO"),
    SAQUE("SAQUE"),
    CARTAO("CARTAO"),
    ENCARGOS_JUROS_CHEQUE_ESPECIAL("ENCARGOS_JUROS_CHEQUE_ESPECIAL"),
    RENDIMENTO_APLIC_FINANCEIRA("RENDIMENTO_APLIC_FINANCEIRA"),
    PORTABILIDADE_SALARIO("PORTABILIDADE_SALARIO"),
    APLICACAO_FINANCEIRA("APLICACAO_FINANCEIRA"),
    RESGATE_APLIC_FINANCEIRA("RESGATE_APLIC_FINANCEIRA"),
    OPERACAO_CREDITO("OPERACAO_CREDITO"),
    TRANSFERENCIA_SALDO_RESERVADO("TRANSFERENCIA_SALDO_RESERVADO"),
    OUTROS("OUTROS");

    private final String value;

    EnumTransactionTypes(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    /** Valor fora do enum é rejeitado (D42). */
    @JsonCreator
    public static EnumTransactionTypes fromValue(String value) {
        for (EnumTransactionTypes item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Valor fora do enum EnumTransactionTypes: " + value);
    }

    /** Usado pelo JAX-RS para converter parâmetros. */
    public static EnumTransactionTypes fromString(String value) {
        return fromValue(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
