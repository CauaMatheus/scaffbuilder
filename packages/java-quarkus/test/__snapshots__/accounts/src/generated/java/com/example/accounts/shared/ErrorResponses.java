// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.shared;

import com.example.accounts.dto.server.common.MetaOnlyRequestDateTimeDTO;
import com.example.accounts.dto.server.error.ResponseErrorMetaSingleDTO;
import com.example.accounts.dto.server.error.ResponseErrorMetaSingleErrorsItemDTO;
import io.quarkus.arc.DefaultBean;
import jakarta.enterprise.context.ApplicationScoped;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Corpo das respostas de erro da principal (D23), no formato ResponseErrorMetaSingle, o tipo de erro mais usado pela spec da principal.
 * Para mudar, crie em src/main um bean que estenda esta classe.
 */
@ApplicationScoped
@DefaultBean
public class ErrorResponses {

    public Object body(ApiException error) {
        return new ResponseErrorMetaSingleDTO(
            List.of(new ResponseErrorMetaSingleErrorsItemDTO(
                error.code(),
                error.title(),
                error.detail())),
            new MetaOnlyRequestDateTimeDTO(
                LocalDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.SECONDS)));
    }
}
