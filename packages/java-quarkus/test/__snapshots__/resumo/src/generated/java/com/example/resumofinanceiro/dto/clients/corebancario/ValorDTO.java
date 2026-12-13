// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.dto.clients.corebancario;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ValorDTO(
    @NotNull
    @Pattern(regexp = "^-?\\d{1,15}\\.\\d{2,4}$")
    String valor,

    @NotNull
    @Pattern(regexp = "^[A-Z]{3}$")
    String moeda
) {
}
