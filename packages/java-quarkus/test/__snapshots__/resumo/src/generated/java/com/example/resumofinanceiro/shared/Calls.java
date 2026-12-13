// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import java.util.function.Function;
import java.util.function.Supplier;

/**
 * Execução das chamadas às secundárias.
 */
public final class Calls {

    private Calls() {
    }

    /**
     * Executa a chamada. Erros HTTP já chegam como {@link ApiException}, traduzidos pela tabela da
     * API (D23); falhas de conexão, timeout e respostas que não podem ser lidas passam por {@code translate}.
     */
    public static <T> T run(Supplier<T> call, Function<RuntimeException, ApiException> translate) {
        try {
            return call.get();
        } catch (ApiException e) {
            throw e;
        } catch (RuntimeException e) {
            throw translate.apply(e);
        }
    }

    /** A falha foi um timeout? */
    public static boolean isTimeout(Throwable error) {
        for (Throwable t = error; t != null; t = t.getCause() == t ? null : t.getCause()) {
            if (t instanceof java.net.SocketTimeoutException
                    || t instanceof java.util.concurrent.TimeoutException
                    || t.getClass().getSimpleName().contains("Timeout")) {
                return true;
            }
        }
        return false;
    }
}
