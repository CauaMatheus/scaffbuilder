// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.dto.server;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record CasoDTO(
    @JsonProperty("class")
    @NotNull
    @Size(min = 1, max = 10)
    String class_,

    @JsonProperty("default")
    @Min(1L)
    @Max(10L)
    Integer default_,

    @JsonProperty("x-valor")
    @DecimalMin(value = "0.5")
    BigDecimal xValor,

    @Pattern(regexp = "(?s).*(?:\\d{3}).*")
    String codigo,

    String livre,

    @Size(max = 5)
    List<@Size(max = 3) String> etiquetas,

    @NotNull
    ResponseEnum resposta,

    @Valid
    FilhoDTO filho,

    List<@Valid PetDTO> pets,

    LocalDateTime quando,

    LocalDate dia
) {
}
