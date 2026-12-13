// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.overdraftlimits;

import com.example.accounts.dto.server.common.LinksDTO;
import com.example.accounts.dto.server.common.MetaDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "ResponseAccountOverdraftLimits")
public record ResponseAccountOverdraftLimitsDTO(
    @NotNull
    @Valid
    AccountOverdraftLimitsDataDTO data,

    @NotNull
    @Valid
    LinksDTO links,

    @NotNull
    @Valid
    MetaDTO meta
) {
}
