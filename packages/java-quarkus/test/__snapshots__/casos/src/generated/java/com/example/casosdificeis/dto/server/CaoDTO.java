// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.dto.server;

import jakarta.validation.constraints.NotNull;

public record CaoDTO(
    @NotNull
    String tipo,

    Boolean late
) implements PetDTO {
}
