// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.dto.server;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;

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

    LocalDateTime atualizadoEm
) {
}
