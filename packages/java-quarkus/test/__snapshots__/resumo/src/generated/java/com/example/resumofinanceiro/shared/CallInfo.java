// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

/**
 * Uma chamada a uma API secundária, para os hooks (D4).
 *
 * @param operation operação da principal em que a chamada acontece
 * @param call id da chamada no fluxo (call-1, call-2…)
 * @param api nome no código da API chamada
 * @param apiOperation operação chamada
 */
public record CallInfo(String operation, String call, String api, String apiOperation) {
}
