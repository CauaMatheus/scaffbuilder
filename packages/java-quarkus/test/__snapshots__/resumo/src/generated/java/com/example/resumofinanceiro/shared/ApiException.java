// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import jakarta.ws.rs.core.Response;

/**
 * Erro que vira uma resposta de erro da API principal, no envelope da spec (D23).
 */
public class ApiException extends RuntimeException {

    private final int status;
    private final String code;
    private final String title;
    private final String detail;

    public ApiException(int status, String code, String title, String detail) {
        this(status, code, title, detail, null);
    }

    public ApiException(int status, String code, String title, String detail, Throwable cause) {
        super(status + " " + code + ": " + detail, cause);
        this.status = status;
        this.code = code;
        this.title = title;
        this.detail = detail;
    }

    /** Erro com código e título tirados do status HTTP. */
    public static ApiException of(int status, String detail, Throwable cause) {
        Response.Status known = Response.Status.fromStatusCode(status);
        String title = known != null ? known.getReasonPhrase() : "HTTP " + status;
        String code = known != null ? known.name() : "HTTP_" + status;
        return new ApiException(status, code, title, detail, cause);
    }

    /** Operação sem fluxo no scaffbuilder (D11). */
    public static ApiException notImplemented(String operation) {
        return of(501, "A operação " + operation + " ainda não foi implementada.", null);
    }

    /** Valor da requisição que uma transformação não conseguiu converter (D10). */
    public static ApiException invalidInput(RuntimeException error) {
        return of(400, "Um valor da requisição não pôde ser convertido.", error);
    }

    public int status() {
        return status;
    }

    public String code() {
        return code;
    }

    public String title() {
        return title;
    }

    public String detail() {
        return detail;
    }
}
