// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.service;

import com.example.casosdificeis.dto.server.casos.CasoDTO;
import com.example.casosdificeis.shared.CallInfo;
import com.example.casosdificeis.shared.RequestContext;

/**
 * Pontos de extensão dos endpoints do grupo casos (D4). Para usar, crie em
 * src/main um bean {@code @ApplicationScoped} que implemente esta interface e sobrescreva só os
 * métodos que precisar; ele substitui o {@link DefaultCasosHooks}.
 */
public interface CasosHooks {

    /** Antes de cada chamada a uma secundária. */
    default void beforeCall(CallInfo call) {
    }

    /** Depois de cada chamada a uma secundária; pode trocar a resposta. */
    default <T> T afterCall(CallInfo call, T response) {
        return response;
    }

    /** Antes de devolver a resposta de criarCaso; pode trocar o corpo. */
    default CasoDTO criarCaso(RequestContext context, CasoDTO response) {
        return response;
    }
}
