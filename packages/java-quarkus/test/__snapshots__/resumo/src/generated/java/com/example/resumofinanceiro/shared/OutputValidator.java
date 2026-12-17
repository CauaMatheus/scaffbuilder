// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import io.quarkus.runtime.LaunchMode;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Valida a resposta da principal só em dev e teste, para pegar erro de mapeamento sem custo em
 * produção (D36).
 */
@ApplicationScoped
public class OutputValidator {

    @Inject
    Validator validator;

    public <T> T check(T body) {
        return checkExcept(body, null);
    }

    /**
     * Como {@link #check}, sem olhar a lista em {@code streamed} (ex.: {@code "itens"}): com
     * streaming ela chega vazia ao corpo, e os itens já foram validados um a um (D30).
     */
    public <T> T checkExcept(T body, String streamed) {
        if (body != null && LaunchMode.current().isDevOrTest()) {
            Set<ConstraintViolation<T>> violations = validator.validate(body).stream()
                    .filter(v -> streamed == null || !v.getPropertyPath().toString().startsWith(streamed))
                    .collect(Collectors.toSet());
            if (!violations.isEmpty()) {
                throw new IllegalStateException("A resposta não segue o contrato da principal: " + violations);
            }
        }
        return body;
    }
}
