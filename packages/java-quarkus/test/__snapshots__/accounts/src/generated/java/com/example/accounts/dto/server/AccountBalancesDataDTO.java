// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;

/**
 * Conjunto de informações das Contas de: depósito à vista, poupança e de pagamento pré-paga
 */
public record AccountBalancesDataDTO(
    @NotNull
    @Valid
    AccountBalancesDataAvailableAmountDTO availableAmount,

    @NotNull
    @Valid
    AccountBalancesDataBlockedAmountDTO blockedAmount,

    @NotNull
    @Valid
    AccountBalancesDataAutomaticallyInvestedAmountDTO automaticallyInvestedAmount,

    @NotNull
    @Size(max = 20)
    LocalDateTime updateDateTime,

    Boolean hasReservedBalance
) {
}
