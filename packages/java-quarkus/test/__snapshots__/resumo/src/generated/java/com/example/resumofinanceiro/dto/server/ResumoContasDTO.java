// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.dto.server;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;
import java.util.List;

public record ResumoContasDTO(
    @NotNull
    List<@Valid ResumoContaDTO> contas,

    @NotNull
    LocalDateTime geradoEm,

    @NotNull
    String origem
) {
}
