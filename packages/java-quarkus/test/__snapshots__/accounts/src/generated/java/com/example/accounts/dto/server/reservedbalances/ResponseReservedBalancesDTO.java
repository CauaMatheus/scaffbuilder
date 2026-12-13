// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.reservedbalances;

import com.example.accounts.dto.server.common.LinksDTO;
import com.example.accounts.dto.server.common.MetaDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "ResponseReservedBalances")
public record ResponseReservedBalancesDTO(
    @Schema(description = "Lista de caixinhas/reservas")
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
