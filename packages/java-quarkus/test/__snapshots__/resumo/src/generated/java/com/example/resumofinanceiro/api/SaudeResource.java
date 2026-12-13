// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.api;

import com.example.resumofinanceiro.dto.server.saude.VerificarSaudeResponse200DTO;
import com.example.resumofinanceiro.service.SaudeService;
import com.example.resumofinanceiro.shared.RequestContext;
import com.example.resumofinanceiro.shared.RequestContexts;
import io.smallrye.common.annotation.RunOnVirtualThread;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.UriInfo;
import java.util.Map;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.jboss.resteasy.reactive.RestResponse;

/**
 * Endpoints do grupo saude de Resumo Financeiro - API fictícia. Validam a entrada (D36), conferem os
 * escopos do token (D12) e delegam ao SaudeService.
 */
@Path("/")
@RunOnVirtualThread
public class SaudeResource {

    @Inject
    SaudeService service;

    @Inject
    RequestContexts requestContexts;

    @GET
    @Path("/saude")
    @Produces(MediaType.APPLICATION_JSON)
    @Operation(operationId = "verificarSaude")
    @APIResponse(
        responseCode = "200",
        description = "Serviço no ar",
        content = @Content(
            mediaType = "application/json",
            schema = @Schema(implementation = VerificarSaudeResponse200DTO.class)
        )
    )
    public RestResponse<VerificarSaudeResponse200DTO> verificarSaude(
            @Context
            UriInfo uriInfo) {
        RequestContext context = requestContexts.create(uriInfo, Map.of());
        return service.verificarSaude(context);
    }
}
