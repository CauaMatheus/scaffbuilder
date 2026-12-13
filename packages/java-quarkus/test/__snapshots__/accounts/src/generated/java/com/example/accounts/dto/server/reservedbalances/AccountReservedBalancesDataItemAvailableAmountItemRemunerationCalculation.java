// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.reservedbalances;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "AccountReservedBalancesDataItemAvailableAmountItemRemunerationCalculation",
    description = "Base de cálculo (dias úteis ou dias corridos)",
    enumeration = {"DIAS_UTEIS", "DIAS_CORRIDOS"},
    example = "DIAS_UTEIS"
)
public enum AccountReservedBalancesDataItemAvailableAmountItemRemunerationCalculation {
    DIAS_UTEIS("DIAS_UTEIS"),
    DIAS_CORRIDOS("DIAS_CORRIDOS");

    private final String value;

    AccountReservedBalancesDataItemAvailableAmountItemRemunerationCalculation(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    /** Valor fora do enum é rejeitado (D42). */
    @JsonCreator
    public static AccountReservedBalancesDataItemAvailableAmountItemRemunerationCalculation fromValue(String value) {
        for (AccountReservedBalancesDataItemAvailableAmountItemRemunerationCalculation item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Valor fora do enum AccountReservedBalancesDataItemAvailableAmountItemRemunerationCalculation: " + value);
    }

    /** Usado pelo JAX-RS para converter parâmetros. */
    public static AccountReservedBalancesDataItemAvailableAmountItemRemunerationCalculation fromString(String value) {
        return fromValue(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
