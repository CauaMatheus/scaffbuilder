// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.accounts;

import com.example.accounts.dto.server.common.LinksDTO;
import com.example.accounts.dto.server.common.MetaDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "ResponseAccountList")
public record ResponseAccountListDTO(
    @Schema(
        description = "Lista de contas depósito à vista, poupança e pagamento pré-pagas mantidas pelo cliente na instituição transmissora e para as quais ele tenha fornecido consentimento"
    )
    @NotNull
    @Size(min = 0)
    List<@Valid AccountDataDTO> data,

    @NotNull
    @Valid
    LinksDTO links,

    @NotNull
    @Valid
    MetaDTO meta
) {
}
