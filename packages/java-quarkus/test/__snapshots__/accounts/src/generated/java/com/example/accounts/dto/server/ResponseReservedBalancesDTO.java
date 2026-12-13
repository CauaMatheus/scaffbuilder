// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record ResponseReservedBalancesDTO(
    @NotNull
    @Size(min = 0)
    List<@Valid AccountReservedBalancesDataItemDTO> data,

    @NotNull
    @Valid
    LinksDTO links,

    @NotNull
    @Valid
    MetaDTO meta
) {
}
