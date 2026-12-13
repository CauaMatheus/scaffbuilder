// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;

/**
 * Meta informações referente à API requisitada.
 */
public record MetaDTO(
    @NotNull
    Integer totalRecords,

    @NotNull
    Integer totalPages,

    @NotNull
    @Size(max = 20)
    LocalDateTime requestDateTime
) {
}
