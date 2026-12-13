// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import com.example.resumofinanceiro.dto.server.error.RespostaErroDTO;
import com.example.resumofinanceiro.dto.server.error.RespostaErroErrosItemDTO;
import io.quarkus.arc.DefaultBean;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.List;

/**
 * Corpo das respostas de erro da principal (D23), no formato RespostaErro, o tipo de erro mais usado pela spec da principal.
 * Para mudar, crie em src/main um bean que estenda esta classe.
 */
@ApplicationScoped
@DefaultBean
public class ErrorResponses {

    public Object body(ApiException error) {
        return new RespostaErroDTO(
            List.of(new RespostaErroErrosItemDTO(
                error.code(),
                error.title(),
                error.detail())));
    }
}
