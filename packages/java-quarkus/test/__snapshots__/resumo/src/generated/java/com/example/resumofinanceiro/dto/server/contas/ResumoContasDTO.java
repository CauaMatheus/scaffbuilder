// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.dto.server.contas;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "ResumoContas")
public record ResumoContasDTO(
    @NotNull
    List<@Valid ResumoContaDTO> contas,

    @Schema(implementation = String.class, format = "date-time")
    @NotNull
    LocalDateTime geradoEm,

    @Schema(format = "uri")
    @NotNull
    String origem
) {
}
