// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.shared;

import io.quarkus.arc.DefaultBean;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.Map;

/**
 * Corpo das respostas de erro da principal (D23), como {"code", "message"}, porque a spec da principal não tem um envelope de erro reconhecível.
 * Para mudar, crie em src/main um bean que estenda esta classe.
 */
@ApplicationScoped
@DefaultBean
public class ErrorResponses {

    public Object body(ApiException error) {
        return Map.of("code", error.code(), "message", error.detail());
    }
}
