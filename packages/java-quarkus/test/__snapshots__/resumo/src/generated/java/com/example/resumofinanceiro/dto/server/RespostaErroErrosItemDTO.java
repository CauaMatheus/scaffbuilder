// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.dto.server;

import jakarta.validation.constraints.NotNull;

public record RespostaErroErrosItemDTO(
    @NotNull
    String codigo,

    @NotNull
    String titulo,

    @NotNull
    String detalhe
) {
}
