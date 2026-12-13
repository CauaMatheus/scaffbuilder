// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.dto.server;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record RespostaErroDTO(
    @NotNull
    @Size(min = 1)
    List<@Valid RespostaErroErrosItemDTO> erros
) {
}
