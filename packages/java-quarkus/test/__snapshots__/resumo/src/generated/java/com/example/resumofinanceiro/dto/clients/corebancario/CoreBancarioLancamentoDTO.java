// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.dto.clients.corebancario;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;

@JsonIgnoreProperties(ignoreUnknown = true)
public record CoreBancarioLancamentoDTO(
    @NotNull
    String id,

    @NotNull
    @Valid
    ValorDTO valor,

    @NotNull
    CoreBancarioLancamentoNatureza natureza,

    @Size(max = 200)
    String descricao,

    @NotNull
    LocalDateTime dataHora
) {
}
