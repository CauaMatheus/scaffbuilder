// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.error;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "ResponseErrorMetaSingleErrorsItem")
public record ResponseErrorMetaSingleErrorsItemDTO(
    @Schema(description = "Código de erro específico do endpoint", pattern = "[\\w\\W\\s]*")
    @NotNull
    @Size(max = 255)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String code,

    @Schema(description = "Título legível por humanos deste erro específico", pattern = "[\\w\\W\\s]*")
    @NotNull
    @Size(max = 255)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String title,

    @Schema(description = "Descrição legível por humanos deste erro específico", pattern = "[\\w\\W\\s]*")
    @NotNull
    @Size(max = 2048)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String detail
) {
}
