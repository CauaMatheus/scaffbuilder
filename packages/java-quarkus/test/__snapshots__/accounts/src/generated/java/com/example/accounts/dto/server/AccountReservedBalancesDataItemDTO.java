// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

public record AccountReservedBalancesDataItemDTO(
    @Size(min = 5, max = 248)
    @Pattern(regexp = "^[^\\s][\\w\\W\\s]*[^\\s]$")
    String reservedName,

    @NotNull
    @Size(min = 1, max = 36)
    UUID reservedIdentification,

    @NotNull
    List<@Valid AccountReservedBalancesDataItemAvailableAmountItemDTO> availableAmount
) {
}
