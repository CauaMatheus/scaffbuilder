// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.dto.server.casos;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import org.eclipse.microprofile.openapi.annotations.media.DiscriminatorMapping;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "Pet",
    oneOf = {GatoDTO.class, CaoDTO.class},
    discriminatorProperty = "tipo",
    discriminatorMapping = {
        @DiscriminatorMapping(value = "gato", schema = GatoDTO.class),
        @DiscriminatorMapping(value = "cao", schema = CaoDTO.class)
    }
)
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, include = JsonTypeInfo.As.EXISTING_PROPERTY, property = "tipo", visible = true)
@JsonSubTypes({
    @JsonSubTypes.Type(value = GatoDTO.class, name = "gato"),
    @JsonSubTypes.Type(value = CaoDTO.class, name = "cao")
})
public sealed interface PetDTO permits GatoDTO, CaoDTO {
}
