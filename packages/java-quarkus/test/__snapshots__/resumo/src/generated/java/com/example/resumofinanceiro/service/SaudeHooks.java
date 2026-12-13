// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.service;

import com.example.resumofinanceiro.dto.server.saude.VerificarSaudeResponse200DTO;
import com.example.resumofinanceiro.shared.ApiException;
import com.example.resumofinanceiro.shared.CallInfo;
import com.example.resumofinanceiro.shared.RequestContext;
import org.jboss.resteasy.reactive.RestResponse;

/**
 * Pontos de extensão dos endpoints do grupo saude (D4). Para usar, crie em
 * src/main um bean {@code @ApplicationScoped} que implemente esta interface e sobrescreva só os
 * métodos que precisar; ele substitui o {@link DefaultSaudeHooks}.
 */
public interface SaudeHooks {

    /** Antes de cada chamada a uma secundária. */
    default void beforeCall(CallInfo call) {
    }

    /** Depois de cada chamada a uma secundária; pode trocar a resposta. */
    default <T> T afterCall(CallInfo call, T response) {
        return response;
    }

    /**
     * verificarSaude não tem fluxo no scaffbuilder e responde 501 (D11). Implemente aqui,
     * num bean em src/main, ou desenhe o fluxo e gere de novo.
     */
    default RestResponse<VerificarSaudeResponse200DTO> verificarSaude(RequestContext context) {
        throw ApiException.notImplemented("verificarSaude");
    }
}
