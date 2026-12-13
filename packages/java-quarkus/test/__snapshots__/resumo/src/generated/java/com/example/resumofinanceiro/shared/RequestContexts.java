// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import io.quarkus.security.identity.SecurityIdentity;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.inject.Instance;
import jakarta.inject.Inject;
import jakarta.ws.rs.core.UriInfo;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Monta o {@link RequestContext} de cada requisição.
 */
@ApplicationScoped
public class RequestContexts {

    @Inject
    Instance<SecurityIdentity> identity;

    /**
     * @param scopeBases para cada parâmetro de escopo ({@code consentId}), a base do escopo no
     *     token ({@code consent})
     */
    public RequestContext create(UriInfo uriInfo, Map<String, String> scopeBases) {
        Map<String, String> values = new LinkedHashMap<>();
        if (!scopeBases.isEmpty() && identity.isResolvable() && !identity.get().isAnonymous()) {
            for (String role : identity.get().getRoles()) {
                for (Map.Entry<String, String> base : scopeBases.entrySet()) {
                    String prefix = base.getValue() + ":";
                    if (role.startsWith(prefix)) {
                        values.putIfAbsent(base.getKey(), role.substring(prefix.length()));
                    }
                }
            }
        }
        // Sem fração de segundo: padrões comuns de date-time (como os do Open Finance) não a aceitam.
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.SECONDS);
        return new RequestContext(uriInfo.getRequestUri().toString(), now, Map.copyOf(values));
    }
}
