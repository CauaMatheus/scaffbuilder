// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.api;

import com.example.casosdificeis.dto.server.CasoDTO;
import com.example.casosdificeis.service.CasosService;
import com.example.casosdificeis.shared.RequestContext;
import com.example.casosdificeis.shared.RequestContexts;
import io.smallrye.common.annotation.RunOnVirtualThread;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.UriInfo;
import java.util.Map;
import org.jboss.resteasy.reactive.RestResponse;

/**
 * Endpoints do grupo casos de Casos difíceis - API fictícia. Validam a entrada (D36), conferem os
 * escopos do token (D12) e delegam ao CasosService.
 */
@Path("/")
@RunOnVirtualThread
public class CasosResource {

    @Inject
    CasosService service;

    @Inject
    RequestContexts requestContexts;

    @POST
    @Path("/casos")
    @Produces(MediaType.APPLICATION_JSON)
    @Consumes(MediaType.APPLICATION_JSON)
    public RestResponse<CasoDTO> criarCaso(
            @NotNull @Valid CasoDTO body,
            @Context UriInfo uriInfo) {
        RequestContext context = requestContexts.create(uriInfo, Map.of());
        return service.criarCaso(context, body);
    }
}
