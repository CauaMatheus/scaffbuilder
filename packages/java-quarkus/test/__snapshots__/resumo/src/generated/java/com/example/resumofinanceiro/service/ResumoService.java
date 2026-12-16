// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.service;

import com.example.resumofinanceiro.api.params.ListarLancamentosDaContaParams;
import com.example.resumofinanceiro.api.params.ResumirContasParams;
import com.example.resumofinanceiro.client.corebancario.CoreBancarioClient;
import com.example.resumofinanceiro.client.corebancario.CoreBancarioErrors;
import com.example.resumofinanceiro.dto.clients.corebancario.CoreBancarioTipoConta;
import com.example.resumofinanceiro.dto.clients.corebancario.LimitesDTO;
import com.example.resumofinanceiro.dto.clients.corebancario.ListaContasDTO;
import com.example.resumofinanceiro.dto.clients.corebancario.ListaLancamentosDTO;
import com.example.resumofinanceiro.dto.clients.corebancario.SaldosDTO;
import com.example.resumofinanceiro.dto.server.contas.ResumoContasDTO;
import com.example.resumofinanceiro.dto.server.lancamentos.LancamentosDTO;
import com.example.resumofinanceiro.mapper.ResumoMapper;
import com.example.resumofinanceiro.shared.ApiException;
import com.example.resumofinanceiro.shared.CallInfo;
import com.example.resumofinanceiro.shared.Calls;
import com.example.resumofinanceiro.shared.Guards;
import com.example.resumofinanceiro.shared.Nulls;
import com.example.resumofinanceiro.shared.OutputValidator;
import com.example.resumofinanceiro.shared.Parallel;
import com.example.resumofinanceiro.shared.RequestContext;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.List;
import java.util.function.Function;
import java.util.function.Supplier;
import org.eclipse.microprofile.rest.client.inject.RestClient;
import org.jboss.resteasy.reactive.RestResponse;

/**
 * Orquestra as chamadas dos endpoints do grupo Resumo (D6, D9, D16). Para mudar o
 * comportamento sem editar este arquivo, use o ResumoHooks.
 */
@ApplicationScoped
public class ResumoService {

    private static final CallInfo RESUMIR_CONTAS_CALL_1 = new CallInfo("resumirContas", "call-1", "core-bancario", "listarContas");
    private static final CallInfo RESUMIR_CONTAS_CALL_2 = new CallInfo("resumirContas", "call-2", "core-bancario", "consultarSaldos");
    private static final CallInfo RESUMIR_CONTAS_CALL_3 = new CallInfo("resumirContas", "call-3", "core-bancario", "consultarLimites");
    private static final CallInfo LISTAR_LANCAMENTOS_DA_CONTA_CALL_1 = new CallInfo("listarLancamentosDaConta", "call-1", "core-bancario", "listarLancamentos");

    @Inject
    @RestClient
    CoreBancarioClient coreBancario;

    @Inject
    ResumoMapper mapper;

    @Inject
    ResumoHooks hooks;

    @Inject
    Parallel parallel;

    @Inject
    OutputValidator outputValidator;

    public RestResponse<ResumoContasDTO> resumirContas(RequestContext context, ResumirContasParams params) {
        // Etapa 1
        ListaContasDTO call1 = callSecondary(RESUMIR_CONTAS_CALL_1, CoreBancarioErrors::failure, () -> coreBancario.listarContas(params.consentimentoId(), null));

        // Etapa 2
        List<ResumoMapper.ResumirContasLoop1> loop1 = parallel.map(Nulls.list(Nulls.get(call1, v -> v.contas())), 10, item -> {
            SaldosDTO call2 = callSecondary(RESUMIR_CONTAS_CALL_2, CoreBancarioErrors::failure, () -> coreBancario.consultarSaldos(Nulls.get(item, v -> v.id())));
            LimitesDTO call3 = Guards.equalTo(Nulls.get(item, v -> v.tipo()), CoreBancarioTipoConta.CORRENTE)
                    ? callSecondary(RESUMIR_CONTAS_CALL_3, CoreBancarioErrors::failure, () -> coreBancario.consultarLimites(Nulls.get(item, v -> v.id())))
                    : null;
            return new ResumoMapper.ResumirContasLoop1(item, call2, call3);
        });

        ResumoContasDTO result = mapper.resumirContas(context, loop1);
        result = outputValidator.check(hooks.resumirContas(context, params, result));
        return RestResponse.ResponseBuilder.ok(result)
                .header("x-correlation-id", Nulls.get(params.xCorrelationId(), v -> v.toString()))
                .build();
    }

    public RestResponse<LancamentosDTO> listarLancamentosDaConta(RequestContext context, ListarLancamentosDaContaParams params) {
        // Etapa 1
        ListaLancamentosDTO call1 = callSecondary(LISTAR_LANCAMENTOS_DA_CONTA_CALL_1, CoreBancarioErrors::failure, () -> coreBancario.listarLancamentos(params.contaId(), null, null, null, null));

        LancamentosDTO result = mapper.listarLancamentosDaConta(call1);
        result = outputValidator.check(hooks.listarLancamentosDaConta(context, params, result));
        return RestResponse.ResponseBuilder.ok(result)
                .build();
    }

    /** Executa uma chamada a uma secundária com os hooks antes e depois (D4) e a tradução de erros (D23). */
    private <T> T callSecondary(CallInfo info, Function<RuntimeException, ApiException> errors, Supplier<T> call) {
        hooks.beforeCall(info);
        T response = Calls.run(call, errors);
        return hooks.afterCall(info, response);
    }
}
