// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.common;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "Meta", description = "Meta informações referente à API requisitada.")
public record MetaDTO(
    @Schema(description = "Número total de registros no resultado", example = "1")
    @NotNull
    Integer totalRecords,

    @Schema(description = "Número total de páginas no resultado", example = "1")
    @NotNull
    Integer totalPages,

    @Schema(
        description = "Data e hora da consulta, conforme especificação RFC-3339, formato UTC.",
        implementation = String.class,
        format = "date-time",
        example = "2021-05-21T08:30:00Z"
    )
    @NotNull
    @Size(max = 20)
    LocalDateTime requestDateTime
) {
}
