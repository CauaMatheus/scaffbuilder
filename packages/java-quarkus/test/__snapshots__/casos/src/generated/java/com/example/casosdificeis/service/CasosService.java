// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.service;

import com.example.casosdificeis.dto.server.casos.CasoDTO;
import com.example.casosdificeis.mapper.CasosMapper;
import com.example.casosdificeis.shared.OutputValidator;
import com.example.casosdificeis.shared.RequestContext;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.jboss.resteasy.reactive.RestResponse;

/**
 * Orquestra as chamadas dos endpoints do grupo casos (D6, D9, D16). Para mudar o
 * comportamento sem editar este arquivo, use o CasosHooks.
 */
@ApplicationScoped
public class CasosService {

    @Inject
    CasosMapper mapper;

    @Inject
    CasosHooks hooks;

    @Inject
    OutputValidator outputValidator;

    public RestResponse<CasoDTO> criarCaso(RequestContext context, CasoDTO body) {
        CasoDTO result = mapper.criarCaso(body);
        result = outputValidator.check(hooks.criarCaso(context, result));
        return RestResponse.ResponseBuilder.ok(result)
                .status(201)
                .build();
    }
}
