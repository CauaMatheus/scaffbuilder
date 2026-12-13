// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * Dados do nó Contexto (D7) de uma requisição.
 *
 * @param requestUri URI completa da requisição recebida
 * @param now data e hora da requisição, em UTC
 * @param scopes valores dos escopos parametrizados do token, por parâmetro ({@code consentId})
 */
public record RequestContext(String requestUri, LocalDateTime now, Map<String, String> scopes) {

    /** Valor de um escopo parametrizado: com {@code consent:urn:abc} no token, {@code scope("consentId")} é {@code urn:abc}. */
    public String scope(String parameter) {
        return scopes.get(parameter);
    }
}
