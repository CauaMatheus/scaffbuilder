// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.client.corebancario;

import com.example.resumofinanceiro.shared.ApiException;
import com.example.resumofinanceiro.shared.Calls;
import jakarta.ws.rs.core.MultivaluedMap;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.rest.client.ext.ResponseExceptionMapper;
import org.jboss.logging.Logger;

/**
 * Tradução dos erros de Core Bancário - API interna fictícia para os da principal (D23): 404 → 404, 4XX → 500, 5XX → 500, timeout → 504.
 * O cliente da principal recebe uma mensagem genérica; os detalhes vão para o log.
 */
public class CoreBancarioErrors implements ResponseExceptionMapper<ApiException> {

    private static final Logger LOG = Logger.getLogger(CoreBancarioErrors.class);
    private static final String API = "core-bancario";
    private static final String DETAIL = "Falha ao chamar um serviço do qual esta API depende.";

    /** Status usado quando a chamada passa do timeout. */
    public static final int TIMEOUT_STATUS = 504;
    /** Status usado quando a resposta não pode ser lida ou não segue o contrato (D42). */
    public static final int INVALID_RESPONSE_STATUS = 500;

    @Override
    public ApiException toThrowable(Response response) {
        int status = response.getStatus();
        LOG.warnf("%s respondeu HTTP %d", API, status);
        return ApiException.of(statusFor(status), DETAIL, null);
    }

    @Override
    public boolean handles(int status, MultivaluedMap<String, Object> headers) {
        return status >= 400;
    }

    /** Status da principal para um erro HTTP desta API. */
    public static int statusFor(int status) {
        if (status == 404) {
            return 404;
        }
        if (status >= 400 && status <= 499) {
            return 500;
        }
        if (status >= 500 && status <= 599) {
            return 500;
        }
        return 500;
    }

    /** Falha sem resposta HTTP: timeout, conexão recusada ou resposta que não pôde ser lida. */
    public static ApiException failure(RuntimeException error) {
        if (Calls.isTimeout(error)) {
            LOG.warnf(error, "%s não respondeu a tempo", API);
            return ApiException.of(TIMEOUT_STATUS, DETAIL, error);
        }
        LOG.warnf(error, "%s: falha na chamada", API);
        return ApiException.of(INVALID_RESPONSE_STATUS, DETAIL, error);
    }
}
