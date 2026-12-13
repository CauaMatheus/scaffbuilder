// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.shared;

import io.quarkus.security.identity.SecurityIdentity;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.Set;

/**
 * Confere os escopos do token (D12, D13): basta uma das alternativas, e cada alternativa exige
 * todos os seus escopos. {@code consent:*} aceita qualquer valor depois de {@code consent:}.
 */
@ApplicationScoped
public class Scopes {

    @Inject
    SecurityIdentity identity;

    public void require(String[]... alternatives) {
        Set<String> roles = identity.getRoles();
        for (String[] scopes : alternatives) {
            if (hasAll(roles, scopes)) {
                return;
            }
        }
        throw ApiException.of(403, "O token não tem os escopos exigidos por esta operação.", null);
    }

    private static boolean hasAll(Set<String> roles, String[] scopes) {
        for (String scope : scopes) {
            boolean found = scope.endsWith(":*")
                    ? roles.stream().anyMatch(role -> role.startsWith(scope.substring(0, scope.length() - 1)))
                    : roles.contains(scope);
            if (!found) {
                return false;
            }
        }
        return true;
    }
}
