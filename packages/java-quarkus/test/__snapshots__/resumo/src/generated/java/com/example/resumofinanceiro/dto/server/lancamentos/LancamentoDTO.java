// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.dto.server.lancamentos;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "Lancamento")
public record LancamentoDTO(
    @NotNull
    String id,

    @NotNull
    String valor,

    @NotNull
    LancamentoNatureza natureza,

    String descricao,

    @Schema(implementation = String.class, format = "date-time")
    LocalDateTime dataHora
) {
}
