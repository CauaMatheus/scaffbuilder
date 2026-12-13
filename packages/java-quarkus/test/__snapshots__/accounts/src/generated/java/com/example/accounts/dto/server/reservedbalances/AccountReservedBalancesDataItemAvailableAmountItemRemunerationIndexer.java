// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.reservedbalances;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "AccountReservedBalancesDataItemAvailableAmountItemRemunerationIndexer",
    description = "Índice utilizado como referência para remuneração da reserva",
    enumeration = {
        "CDI",
        "DI",
        "TR",
        "IPCA",
        "IGP_M",
        "IGP_DI",
        "INPC",
        "BCP",
        "TLC",
        "SELIC",
        "PRE_FIXADO",
        "OUTROS"
    },
    example = "CDI"
)
public enum AccountReservedBalancesDataItemAvailableAmountItemRemunerationIndexer {
    CDI("CDI"),
    DI("DI"),
    TR("TR"),
    IPCA("IPCA"),
    IGP_M("IGP_M"),
    IGP_DI("IGP_DI"),
    INPC("INPC"),
    BCP("BCP"),
    TLC("TLC"),
    SELIC("SELIC"),
    PRE_FIXADO("PRE_FIXADO"),
    OUTROS("OUTROS");

    private final String value;

    AccountReservedBalancesDataItemAvailableAmountItemRemunerationIndexer(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    /** Valor fora do enum é rejeitado (D42). */
    @JsonCreator
    public static AccountReservedBalancesDataItemAvailableAmountItemRemunerationIndexer fromValue(String value) {
        for (AccountReservedBalancesDataItemAvailableAmountItemRemunerationIndexer item : values()) {
            if (item.value.equals(value)) {
                return item;
            }
        }
        throw new IllegalArgumentException("Valor fora do enum AccountReservedBalancesDataItemAvailableAmountItemRemunerationIndexer: " + value);
    }

    /** Usado pelo JAX-RS para converter parâmetros. */
    public static AccountReservedBalancesDataItemAvailableAmountItemRemunerationIndexer fromString(String value) {
        return fromValue(value);
    }

    @Override
    public String toString() {
        return String.valueOf(value);
    }
}
