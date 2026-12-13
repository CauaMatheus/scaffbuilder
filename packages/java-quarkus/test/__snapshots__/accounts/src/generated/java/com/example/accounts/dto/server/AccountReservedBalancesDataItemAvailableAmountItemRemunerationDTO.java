// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Remuneração aplicada a reserva
 */
public record AccountReservedBalancesDataItemAvailableAmountItemRemunerationDTO(
    @Size(min = 8, max = 8)
    @Pattern(regexp = "^\\d{1}\\.\\d{6}$")
    String preFixedRate,

    @Size(min = 8, max = 8)
    @Pattern(regexp = "^\\d{1}\\.\\d{6}$")
    String postFixedIndexerPercentage,

    @NotNull
    AccountReservedBalancesDataItemAvailableAmountItemRemunerationRateType rateType,

    @NotNull
    AccountReservedBalancesDataItemAvailableAmountItemRemunerationIndexer indexer,

    @NotNull
    AccountReservedBalancesDataItemAvailableAmountItemRemunerationCalculation calculation,

    @NotNull
    AccountReservedBalancesDataItemAvailableAmountItemRemunerationRatePeriodicity ratePeriodicity,

    @Size(max = 50)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String indexerAdditionalInfo
) {
}
