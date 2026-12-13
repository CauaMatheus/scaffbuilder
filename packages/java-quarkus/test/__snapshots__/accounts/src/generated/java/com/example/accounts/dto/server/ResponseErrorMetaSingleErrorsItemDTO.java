// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record ResponseErrorMetaSingleErrorsItemDTO(
    @NotNull
    @Size(max = 255)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String code,

    @NotNull
    @Size(max = 255)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String title,

    @NotNull
    @Size(max = 2048)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String detail
) {
}
