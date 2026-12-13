// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.clients.corebancario;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDateTime;

@JsonIgnoreProperties(ignoreUnknown = true)
public record SaldosDTO(
    @NotNull
    @Valid
    ValorDTO disponivel,

    @NotNull
    @Valid
    ValorDTO bloqueado,

    @NotNull
    @Valid
    ValorDTO investido,

    @NotNull
    LocalDateTime atualizadoEm
) {
}
