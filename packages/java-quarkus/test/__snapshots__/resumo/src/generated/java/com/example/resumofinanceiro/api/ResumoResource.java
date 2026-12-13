// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.api;

import com.example.resumofinanceiro.dto.server.LancamentosDTO;
import com.example.resumofinanceiro.dto.server.ResumoContasDTO;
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

    /**
     * Saldo e limite de cada conta do consentimento
     */
    @GET
    @Path("/resumos/contas")
    @Produces(MediaType.APPLICATION_JSON)
    public RestResponse<ResumoContasDTO> resumirContas(
            @QueryParam("consentimentoId") @NotNull @Size(max = 256) String consentimentoId,
            @HeaderParam("x-correlation-id") @NotNull UUID xCorrelationId,
            @Context UriInfo uriInfo) {
        RequestContext context = requestContexts.create(uriInfo, Map.of());
        return service.resumirContas(context, consentimentoId, xCorrelationId);
    }

    @GET
    @Path("/resumos/contas/{contaId}/lancamentos")
    @Produces(MediaType.APPLICATION_JSON)
    public RestResponse<LancamentosDTO> listarLancamentosDaConta(
            @PathParam("contaId") @NotNull String contaId,
            @Context UriInfo uriInfo) {
        RequestContext context = requestContexts.create(uriInfo, Map.of());
        return service.listarLancamentosDaConta(context, contaId);
    }
}
