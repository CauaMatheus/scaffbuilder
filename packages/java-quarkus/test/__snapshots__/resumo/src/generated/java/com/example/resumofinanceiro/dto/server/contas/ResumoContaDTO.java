// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.dto.server.contas;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "ResumoConta")
public record ResumoContaDTO(
    @NotNull
    String contaId,

    @NotNull
    TipoConta tipo,

    @NotNull
    String saldoDisponivel,

    @NotNull
    String moeda,

    String limiteDisponivel,

    @Schema(implementation = String.class, format = "date-time")
    LocalDateTime atualizadoEm
) {
}
