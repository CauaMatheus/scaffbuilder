// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Referências para outros recusos da API requisitada.
 */
public record LinksAccountIdDTO(
    @NotNull
    @Size(max = 4048)
    String self,

    @Size(max = 4048)
    String first,

    @Size(max = 4048)
    String prev,

    @Size(max = 4048)
    String next,

    @Size(max = 4048)
    String last
) {
}
