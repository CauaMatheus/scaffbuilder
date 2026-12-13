// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.accounts;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "LinksAccountId", description = "Referências para outros recusos da API requisitada.")
public record LinksAccountIdDTO(
    @Schema(
        description = "URI completo que gerou a resposta atual.",
        format = "url",
        example = "https://api.banco.com.br/open-banking/api/v2/resource"
    )
    @NotNull
    @Size(max = 4048)
    String self,

    @Schema(
        description = "URI da primeira página que originou essa lista de resultados. Restrição - Obrigatório quando não for a primeira página da resposta",
        format = "url",
        example = "https://api.banco.com.br/open-banking/api/v2/resource"
    )
    @Size(max = 4048)
    String first,

    @Schema(
        description = "URI da página anterior dessa lista de resultados. Restrição - \tObrigatório quando não for a primeira página da resposta",
        format = "url",
        example = "https://api.banco.com.br/open-banking/api/v2/resource"
    )
    @Size(max = 4048)
    String prev,

    @Schema(
        description = "URI da próxima página dessa lista de resultados. Restrição - Obrigatório quando não for a última página da resposta",
        format = "url",
        example = "https://api.banco.com.br/open-banking/api/v2/resource"
    )
    @Size(max = 4048)
    String next,

    @Schema(
        description = "URI da última página dessa lista de resultados. Restrição - Obrigatório quando não for a última página da resposta",
        format = "url",
        example = "https://api.banco.com.br/open-banking/api/v2/resource"
    )
    @Size(max = 4048)
    String last
) {
}
