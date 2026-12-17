// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.service;

import com.example.resumofinanceiro.api.params.ListarLancamentosDaContaParams;
import com.example.resumofinanceiro.api.params.ResumirContasParams;
import com.example.resumofinanceiro.dto.server.contas.ResumoContasDTO;
import com.example.resumofinanceiro.dto.server.lancamentos.LancamentoDTO;
import com.example.resumofinanceiro.dto.server.lancamentos.LancamentosDTO;
import com.example.resumofinanceiro.shared.CallInfo;
import com.example.resumofinanceiro.shared.RequestContext;

/**
 * Pontos de extensão dos endpoints do grupo Resumo (D4). Para usar, crie em
 * src/main um bean {@code @ApplicationScoped} que implemente esta interface e sobrescreva só os
 * métodos que precisar; ele substitui o {@link DefaultResumoHooks}.
 */
public interface ResumoHooks {

    /** Antes de cada chamada a uma secundária. */
    default void beforeCall(CallInfo call) {
    }

    /** Depois de cada chamada a uma secundária; pode trocar a resposta. */
    default <T> T afterCall(CallInfo call, T response) {
        return response;
    }

    /** Antes de devolver a resposta de resumirContas; pode trocar o corpo. */
    default ResumoContasDTO resumirContas(
            RequestContext context,
            ResumirContasParams params,
            ResumoContasDTO response) {
        return response;
    }

    /** Cada item de itens na resposta de listarLancamentosDaConta, antes de ser escrito (streaming, D30); devolva null para descartar o item. */
    default LancamentoDTO listarLancamentosDaContaItem(
            RequestContext context,
            ListarLancamentosDaContaParams params,
            LancamentoDTO item) {
        return item;
    }

    /**
     * Antes de escrever o resto da resposta de listarLancamentosDaConta; pode trocar o corpo. Com streaming
     * (D30), a lista itens chega vazia: cada item já passou por listarLancamentosDaContaItem.
     */
    default LancamentosDTO listarLancamentosDaConta(
            RequestContext context,
            ListarLancamentosDaContaParams params,
            LancamentosDTO response) {
        return response;
    }
}
