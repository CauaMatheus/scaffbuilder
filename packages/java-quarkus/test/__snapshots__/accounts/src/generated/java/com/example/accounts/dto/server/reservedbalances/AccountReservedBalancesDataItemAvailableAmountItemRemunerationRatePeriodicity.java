// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.reservedbalances;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "AccountReservedBalancesDataItemAvailableAmountItemRemunerationRatePeriodicity",
    description = "Periodicidade da taxa de remuneração (mensal, anual, diário, semestral)",
    enumeration = {"MENSAL", "ANUAL", "DIARIO", "SEMESTRAL"},
    example = "MENSAL"
)
public enum AccountReservedBalancesDataItemAvailableAmountItemRemunerationRatePeriodicity {
    MENSAL("MENSAL"),
    ANUAL("ANUAL"),
    DIARIO("DIARIO"),
    SEMESTRAL("SEMESTRAL");

    private final String value;

    AccountReservedBalancesDataItemAvailableAmountItemRemunerationRatePeriodicity(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    /** Valor fora do enum é rejeitado (D42). */
    @JsonCreator
    public static AccountReservedBalancesDataItemAvailableAmountItemRemunerationRatePeriodicity fromValue(String value) {
        for (AccountReservedBalancesDataItemAvailableAmountItemRemunerationRatePeriodicity item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Valor fora do enum AccountReservedBalancesDataItemAvailableAmountItemRemunerationRatePeriodicity: " + value);
    }

    /** Usado pelo JAX-RS para converter parâmetros. */
    public static AccountReservedBalancesDataItemAvailableAmountItemRemunerationRatePeriodicity fromString(String value) {
        return fromValue(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
