// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import io.quarkus.runtime.LaunchMode;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.util.Set;

/**
 * Valida a resposta da principal só em dev e teste, para pegar erro de mapeamento sem custo em
 * produção (D36).
 */
@ApplicationScoped
public class OutputValidator {

    @Inject
    Validator validator;

    public <T> T check(T body) {
        if (body != null && LaunchMode.current().isDevOrTest()) {
            Set<ConstraintViolation<T>> violations = validator.validate(body);
            if (!violations.isEmpty()) {
                throw new IllegalStateException("A resposta não segue o contrato da principal: " + violations);
            }
        }
        return body;
    }
}
