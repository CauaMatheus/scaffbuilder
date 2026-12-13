// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.clients.corebancario;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ContaDTO(
    @NotNull
    String id,

    @NotNull
    @Pattern(regexp = "^\\d{4}$")
    String agencia,

    @NotNull
    @Size(max = 20)
    String numero,

    @Size(max = 1)
    String digito,

    @NotNull
    TipoConta tipo,

    @NotNull
    @Valid
    InstituicaoDTO instituicao
) {
}
