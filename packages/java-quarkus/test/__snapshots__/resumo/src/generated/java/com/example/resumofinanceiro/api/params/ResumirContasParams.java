// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.api.params;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.QueryParam;
import java.util.UUID;
import org.eclipse.microprofile.openapi.annotations.enums.SchemaType;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;

/**
 * Parâmetros de path, query e header de resumirContas, lidos pelo Quarkus (@BeanParam)
 * e validados antes de chegar ao ResumoService (D36).
 */
public record ResumirContasParams(
    @QueryParam("consentimentoId")
    @Parameter(required = true, schema = @Schema(type = SchemaType.STRING, maxLength = 256))
    @NotNull
    @Size(max = 256)
    String consentimentoId,

    @HeaderParam("x-correlation-id")
    @Parameter(required = true, schema = @Schema(type = SchemaType.STRING, format = "uuid"))
    @NotNull
    UUID xCorrelationId
) {
}
