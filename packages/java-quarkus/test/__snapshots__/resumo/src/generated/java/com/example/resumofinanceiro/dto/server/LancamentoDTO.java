// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.dto.server;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;

public record LancamentoDTO(
    @NotNull
    String id,

    @NotNull
    String valor,

    @NotNull
    LancamentoNatureza natureza,

    String descricao,

    LocalDateTime dataHora
) {
}
