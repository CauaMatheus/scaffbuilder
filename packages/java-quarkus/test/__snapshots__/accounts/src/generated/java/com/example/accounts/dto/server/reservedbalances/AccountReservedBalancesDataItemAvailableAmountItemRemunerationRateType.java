// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.reservedbalances;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "AccountReservedBalancesDataItemAvailableAmountItemRemunerationRateType",
    description = "Tipo da taxa de remuneração (linear ou exponencial)",
    enumeration = {"LINEAR", "EXPONENCIAL"},
    example = "LINEAR"
)
public enum AccountReservedBalancesDataItemAvailableAmountItemRemunerationRateType {
    LINEAR("LINEAR"),
    EXPONENCIAL("EXPONENCIAL");

    private final String value;

    AccountReservedBalancesDataItemAvailableAmountItemRemunerationRateType(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    /** Valor fora do enum é rejeitado (D42). */
    @JsonCreator
    public static AccountReservedBalancesDataItemAvailableAmountItemRemunerationRateType fromValue(String value) {
        for (AccountReservedBalancesDataItemAvailableAmountItemRemunerationRateType item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Valor fora do enum AccountReservedBalancesDataItemAvailableAmountItemRemunerationRateType: " + value);
    }

    /** Usado pelo JAX-RS para converter parâmetros. */
    public static AccountReservedBalancesDataItemAvailableAmountItemRemunerationRateType fromString(String value) {
        return fromValue(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
