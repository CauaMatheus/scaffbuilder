// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.accounts;

import com.example.accounts.dto.server.common.MetaDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "ResponseAccountIdentification")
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
