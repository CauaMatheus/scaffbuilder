// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

/**
 * Tipos de contas. Modalidades tradicionais previstas pela Resolução 4.753, não contemplando
 * contas vinculadas, conta de domiciliados no exterior, contas em moedas estrangeiras e conta
 * correspondente moeda eletrônica. Vide Enum Conta de depósito à vista ou Conta corrente - é o
 * tipo mais comum. Nela, o dinheiro fica à sua disposição para ser sacado a qualquer momento. Essa
 * conta não gera rendimentos…
 */
public enum EnumAccountType {
    CONTA_DEPOSITO_A_VISTA("CONTA_DEPOSITO_A_VISTA"),
    CONTA_POUPANCA("CONTA_POUPANCA"),
    CONTA_PAGAMENTO_PRE_PAGA("CONTA_PAGAMENTO_PRE_PAGA");

    private final String value;

    EnumAccountType(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    /** Valor fora do enum é rejeitado (D42). */
    @JsonCreator
    public static EnumAccountType fromValue(String value) {
        for (EnumAccountType item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Valor fora do enum EnumAccountType: " + value);
    }

    /** Usado pelo JAX-RS para converter parâmetros. */
    public static EnumAccountType fromString(String value) {
        return fromValue(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
