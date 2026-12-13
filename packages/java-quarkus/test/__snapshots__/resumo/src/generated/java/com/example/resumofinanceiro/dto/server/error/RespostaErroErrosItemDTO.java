// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.dto.server.error;

import jakarta.validation.constraints.NotNull;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "RespostaErroErrosItem")
public record RespostaErroErrosItemDTO(
    @NotNull
    String codigo,

    @NotNull
    String titulo,

    @NotNull
    String detalhe
) {
}
