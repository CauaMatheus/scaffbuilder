// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.api.params;

import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.PathParam;
import org.eclipse.microprofile.openapi.annotations.enums.SchemaType;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;

/**
 * Parâmetros de path, query e header de listarLancamentosDaConta, lidos pelo Quarkus (@BeanParam)
 * e validados antes de chegar ao ResumoService (D36).
 */
public record ListarLancamentosDaContaParams(
    @PathParam("contaId")
    @Parameter(required = true, schema = @Schema(type = SchemaType.STRING))
    @NotNull
    String contaId
) {
}
