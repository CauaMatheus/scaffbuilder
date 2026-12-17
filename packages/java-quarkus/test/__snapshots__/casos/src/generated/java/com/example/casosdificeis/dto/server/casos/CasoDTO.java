// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.dto.server.casos;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "Caso")
public record CasoDTO(
    @JsonProperty("class")
    @NotNull
    @Size(min = 1, max = 10)
    String class_,

    @JsonProperty("default")
    @DecimalMin(value = "0", inclusive = false)
    @DecimalMax(value = "10")
    Integer default_,

    @JsonProperty("x-valor")
    @DecimalMin(value = "0.5")
    BigDecimal xValor,

    @Schema(pattern = "\\d{3}")
    @Pattern(regexp = "(?s).*(?:\\d{3}).*")
    String codigo,

    @Schema(pattern = "^[^]+$")
    String livre,

    @Size(max = 5)
    List<@Size(max = 3) String> etiquetas,

    @NotNull
    ResponseEnum resposta,

    @Valid
    FilhoDTO filho,

    List<@Valid PetDTO> pets,

    @Schema(implementation = String.class, format = "date-time")
    LocalDateTime quando,

    @Schema(implementation = String.class, format = "date")
    LocalDate dia,

    @Schema(description = "Texto que a transformação \"Converter\" lê como número.")
    String texto,

    @Valid
    TransformacoesDTO transformacoes
) {
}
