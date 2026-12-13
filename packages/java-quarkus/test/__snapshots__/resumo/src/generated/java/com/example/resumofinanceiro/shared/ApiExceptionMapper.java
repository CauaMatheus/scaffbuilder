// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import jakarta.inject.Inject;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;
import org.jboss.logging.Logger;

/**
 * Transforma {@link ApiException} na resposta de erro da spec da principal (D23).
 */
@Provider
public class ApiExceptionMapper implements ExceptionMapper<ApiException> {

    private static final Logger LOG = Logger.getLogger(ApiExceptionMapper.class);

    @Inject
    ErrorResponses errors;

    @Override
    public Response toResponse(ApiException exception) {
        if (exception.status() >= 500) {
            LOG.warn(exception.getMessage(), exception.getCause());
        }
        return Response.status(exception.status())
                .type(MediaType.APPLICATION_JSON)
                .entity(errors.body(exception))
                .build();
    }
}
