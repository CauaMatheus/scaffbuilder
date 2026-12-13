// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.dto.server.casos;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.UUID;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "Filho")
public class FilhoDTO extends BaseDTO {

    @JsonProperty("nome")
    private final String nome;

    @JsonCreator
    public FilhoDTO(
        @JsonProperty("id") UUID id,
        @JsonProperty("nome") String nome
    ) {
        super(id);
        this.nome = nome;
    }

    public String nome() {
        return nome;
    }
}
