// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record AccountReservedBalancesDataItemAvailableAmountItemDTO(
    @NotNull
    @Size(min = 4, max = 20)
    @Pattern(regexp = "^\\d{1,15}\\.\\d{2,4}$")
    String amount,

    @NotNull
    @Size(max = 3)
    @Pattern(regexp = "^[A-Z]{3}$")
    String currency,

    @Valid
    AccountReservedBalancesDataItemAvailableAmountItemRemunerationDTO remuneration
) {
}
