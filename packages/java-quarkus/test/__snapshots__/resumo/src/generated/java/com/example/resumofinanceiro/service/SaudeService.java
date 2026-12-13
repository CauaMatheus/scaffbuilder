// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.service;

import com.example.resumofinanceiro.dto.server.saude.VerificarSaudeResponse200DTO;
import com.example.resumofinanceiro.mapper.SaudeMapper;
import com.example.resumofinanceiro.shared.RequestContext;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.jboss.resteasy.reactive.RestResponse;

/**
 * Orquestra as chamadas dos endpoints do grupo saude (D6, D9, D16). Para mudar o
 * comportamento sem editar este arquivo, use o SaudeHooks.
 */
@ApplicationScoped
public class SaudeService {

    @Inject
    SaudeMapper mapper;

    @Inject
    SaudeHooks hooks;

    public RestResponse<VerificarSaudeResponse200DTO> verificarSaude(RequestContext context) {
        return hooks.verificarSaude(context);
    }
}
