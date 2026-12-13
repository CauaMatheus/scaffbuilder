// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.dto.server.casos;

import jakarta.validation.constraints.NotNull;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "Cao")
public record CaoDTO(
    @NotNull
    String tipo,

    Boolean late
) implements PetDTO {
}
