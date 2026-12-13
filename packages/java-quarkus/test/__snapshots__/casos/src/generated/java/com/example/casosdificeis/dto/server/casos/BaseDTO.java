// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.dto.server.casos;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "Base")
public class BaseDTO {

    @JsonProperty("id")
    @Schema(implementation = String.class, format = "uuid")
    @NotNull
    private final UUID id;

    @JsonCreator
    public BaseDTO(
        @JsonProperty("id") UUID id
    ) {
        this.id = id;
    }

    public UUID id() {
        return id;
    }
}
