// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.mapper;

import com.example.resumofinanceiro.dto.clients.corebancario.ContaDTO;
import com.example.resumofinanceiro.dto.clients.corebancario.CoreBancarioLancamentoDTO;
import com.example.resumofinanceiro.dto.clients.corebancario.CoreBancarioTipoConta;
import com.example.resumofinanceiro.dto.clients.corebancario.LimitesDTO;
import com.example.resumofinanceiro.dto.clients.corebancario.SaldosDTO;
import com.example.resumofinanceiro.dto.server.contas.ResumoContaDTO;
import com.example.resumofinanceiro.dto.server.contas.ResumoContasDTO;
import com.example.resumofinanceiro.dto.server.contas.TipoConta;
import com.example.resumofinanceiro.dto.server.lancamentos.LancamentoDTO;
import com.example.resumofinanceiro.dto.server.lancamentos.LancamentoNatureza;
import com.example.resumofinanceiro.dto.server.lancamentos.LancamentosDTO;
import com.example.resumofinanceiro.shared.Nulls;
import com.example.resumofinanceiro.shared.RequestContext;
import jakarta.enterprise.context.ApplicationScoped;
import java.math.BigDecimal;
import java.util.List;

/**
 * Mapeamento entre os campos dos endpoints do grupo Resumo, como desenhado no canvas.
 */
@ApplicationScoped
public class ResumoMapper {

    /** Um item do "Para cada" loop-1 de resumirContas e as respostas das chamadas feitas para ele. */
    public record ResumirContasLoop1(ContaDTO item, SaldosDTO call2, LimitesDTO call3) {
    }

    /** Corpo da resposta de resumirContas. */
    public ResumoContasDTO resumirContas(RequestContext context, List<ResumirContasLoop1> loop1) {
        return new ResumoContasDTO(
                loop1.stream()
                    .map(e -> new ResumoContaDTO(
                        Nulls.get(e.item(), v -> v.id()),
                        ResumoMapper.resumirContasTransform1(Nulls.get(e.item(), v -> v.tipo())),
                        Nulls.get(Nulls.get(e.call2(), v -> v.disponivel()), v -> v.valor()),
                        Nulls.get(Nulls.get(e.call2(), v -> v.disponivel()), v -> v.moeda()),
                        Nulls.get(Nulls.get(e.call3(), v -> v.chequeEspecial()), v -> v.valor()),
                        Nulls.get(e.call2(), v -> v.atualizadoEm())))
                    .toList(),
                context.now(),
                context.requestUri());
    }

    /** Um item de itens na resposta de listarLancamentosDaConta, escrito com streaming (D30). */
    public LancamentoDTO listarLancamentosDaContaItem(CoreBancarioLancamentoDTO item) {
        return new LancamentoDTO(
                Nulls.get(item, v -> v.id()),
                Nulls.get(Nulls.get(item, v -> v.valor()), v -> v.valor()),
                Nulls.get(Nulls.get(item, v -> v.natureza()), v -> LancamentoNatureza.fromValue(v.value())),
                Nulls.get(item, v -> v.descricao()),
                Nulls.get(item, v -> v.dataHora()));
    }

    /** Corpo da resposta de listarLancamentosDaConta sem a lista itens, que é escrita com streaming (D30). */
    public LancamentosDTO listarLancamentosDaConta() {
        return new LancamentosDTO(
                List.of());
    }

    /** Tabela de valores de transform-1 em resumirContas (D42). */
    public static TipoConta resumirContasTransform1(CoreBancarioTipoConta value) {
        if (value == null) {
            return null;
        }
        return switch (value) {
            case CORRENTE -> TipoConta.CONTA_CORRENTE;
            case POUPANCA -> TipoConta.CONTA_POUPANCA;
            case PAGAMENTO -> TipoConta.CONTA_PAGAMENTO;
        };
    }
}
