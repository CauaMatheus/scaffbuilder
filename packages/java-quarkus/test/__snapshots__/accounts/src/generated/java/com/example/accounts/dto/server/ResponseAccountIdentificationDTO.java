// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record ResponseAccountIdentificationDTO(
    @NotNull
    @Valid
    AccountIdentificationDataDTO data,

    @NotNull
    @Valid
    LinksAccountIdDTO links,

    @NotNull
    @Valid
    MetaDTO meta
) {
}
