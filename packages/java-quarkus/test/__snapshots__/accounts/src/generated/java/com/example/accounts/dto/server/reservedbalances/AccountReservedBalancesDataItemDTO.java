// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.reservedbalances;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "AccountReservedBalancesDataItem")
public record AccountReservedBalancesDataItemDTO(
    @Schema(description = "Nome dado pelo usuário para a reserva", example = "Caixinha Paras Férias")
    @Size(min = 5, max = 248)
    @Pattern(regexp = "^[^\\s][\\w\\W\\s]*[^\\s]$")
    String reservedName,

    @Schema(
        description = "Identificador único da reserva",
        implementation = String.class,
        format = "uuid",
        pattern = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
        example = "d78fc4e5-37ca-4da3-adf2-9b082bf92280"
    )
    @NotNull
    @Size(min = 1, max = 36)
    UUID reservedIdentification,

    @Schema(description = "Saldo que se encontra disponível na reserva", minLength = 1)
    @NotNull
    List<@Valid AccountReservedBalancesDataItemAvailableAmountItemDTO> availableAmount
) {
}
