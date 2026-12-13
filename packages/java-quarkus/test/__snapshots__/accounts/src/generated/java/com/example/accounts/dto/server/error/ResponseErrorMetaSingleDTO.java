// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.error;

import com.example.accounts.dto.server.common.MetaOnlyRequestDateTimeDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "ResponseErrorMetaSingle")
public record ResponseErrorMetaSingleDTO(
    @NotNull
    @Size(min = 1, max = 13)
    List<@Valid ResponseErrorMetaSingleErrorsItemDTO> errors,

    @Valid
    MetaOnlyRequestDateTimeDTO meta
) {
}
