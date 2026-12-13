// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.api;

import com.example.resumofinanceiro.dto.server.contas.ResumoContasDTO;
import com.example.resumofinanceiro.dto.server.lancamentos.LancamentosDTO;
import com.example.resumofinanceiro.service.ResumoService;
import com.example.resumofinanceiro.shared.RequestContext;
import com.example.resumofinanceiro.shared.RequestContexts;
import io.smallrye.common.annotation.RunOnVirtualThread;
import jakarta.inject.Inject;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.UriInfo;
import java.util.Map;
import java.util.UUID;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.enums.SchemaType;
import org.eclipse.microprofile.openapi.annotations.headers.Header;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
import org.jboss.resteasy.reactive.RestResponse;

/**
 * Endpoints do grupo Resumo de Resumo Financeiro - API fictícia. Validam a entrada (D36), conferem os
 * escopos do token (D12) e delegam ao ResumoService.
 */
@Path("/")
@RunOnVirtualThread
public class ResumoResource {

    @Inject
    ResumoService service;

    @Inject
    RequestContexts requestContexts;

    @GET
    @Path("/resumos/contas")
    @Produces(MediaType.APPLICATION_JSON)
    @Operation(operationId = "resumirContas", summary = "Saldo e limite de cada conta do consentimento")
    @Tag(name = "Resumo")
    @APIResponse(
        responseCode = "200",
        description = "Resumo das contas",
        headers = @Header(
            name = "x-correlation-id",
            required = true,
            schema = @Schema(type = SchemaType.STRING, format = "uuid")
        ),
        content = @Content(
            mediaType = "application/json",
            schema = @Schema(implementation = ResumoContasDTO.class)
        )
    )
    @APIResponse(responseCode = "400", ref = "Erro")
    @APIResponse(responseCode = "404", ref = "Erro")
    @APIResponse(responseCode = "500", ref = "Erro")
    @APIResponse(responseCode = "504", ref = "Erro")
    public RestResponse<ResumoContasDTO> resumirContas(
            @QueryParam("consentimentoId")
            @Parameter(required = true, schema = @Schema(type = SchemaType.STRING, maxLength = 256))
            @NotNull
            @Size(max = 256)
            String consentimentoId,

            @HeaderParam("x-correlation-id")
            @Parameter(required = true, schema = @Schema(type = SchemaType.STRING, format = "uuid"))
            @NotNull
            UUID xCorrelationId,

            @Context
            UriInfo uriInfo) {
        RequestContext context = requestContexts.create(uriInfo, Map.of());
        return service.resumirContas(context, consentimentoId, xCorrelationId);
    }

    @GET
    @Path("/resumos/contas/{contaId}/lancamentos")
    @Produces(MediaType.APPLICATION_JSON)
    @Operation(operationId = "listarLancamentosDaConta")
    @Tag(name = "Resumo")
    @APIResponse(
        responseCode = "200",
        description = "Lançamentos",
        content = @Content(
            mediaType = "application/json",
            schema = @Schema(implementation = LancamentosDTO.class)
        )
    )
    @APIResponse(responseCode = "500", ref = "Erro")
    public RestResponse<LancamentosDTO> listarLancamentosDaConta(
            @PathParam("contaId")
            @Parameter(required = true, schema = @Schema(type = SchemaType.STRING))
            @NotNull
            String contaId,

            @Context
            UriInfo uriInfo) {
        RequestContext context = requestContexts.create(uriInfo, Map.of());
        return service.listarLancamentosDaConta(context, contaId);
    }
}
