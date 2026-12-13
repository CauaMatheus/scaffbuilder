// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.mapper;

import com.example.accounts.dto.clients.corebancario.ListaContasDTO;
import com.example.accounts.dto.clients.corebancario.SaldosDTO;
import com.example.accounts.dto.server.AccountBalancesDataAutomaticallyInvestedAmountDTO;
import com.example.accounts.dto.server.AccountBalancesDataAvailableAmountDTO;
import com.example.accounts.dto.server.AccountBalancesDataBlockedAmountDTO;
import com.example.accounts.dto.server.AccountBalancesDataDTO;
import com.example.accounts.dto.server.AccountDataDTO;
import com.example.accounts.dto.server.LinksDTO;
import com.example.accounts.dto.server.MetaDTO;
import com.example.accounts.dto.server.ResponseAccountBalancesDTO;
import com.example.accounts.dto.server.ResponseAccountListDTO;
import com.example.accounts.shared.Nulls;
import com.example.accounts.shared.RequestContext;
import jakarta.enterprise.context.ApplicationScoped;

/**
 * Mapeamento entre os campos dos endpoints do grupo Accounts, como desenhado no canvas.
 */
@ApplicationScoped
public class AccountsMapper {

    /** Corpo da resposta de accountsGetAccounts. */
    public ResponseAccountListDTO accountsGetAccounts(RequestContext context, ListaContasDTO call1) {
        return new ResponseAccountListDTO(
                Nulls.list(Nulls.get(call1, v -> v.contas())).stream()
                    .map(item -> new AccountDataDTO(
                        Nulls.get(Nulls.get(item, v -> v.instituicao()), v -> v.nome()),
                        Nulls.get(Nulls.get(item, v -> v.instituicao()), v -> v.cnpj()),
                        null /* TODO: os valores de TipoConta e EnumAccountType são diferentes e precisam de uma tabela de valores (D42) */,
                        Nulls.get(Nulls.get(item, v -> v.instituicao()), v -> v.compe()),
                        Nulls.get(item, v -> v.agencia()),
                        Nulls.get(item, v -> v.numero()),
                        Nulls.get(item, v -> v.digito()),
                        Nulls.get(item, v -> v.id())))
                    .toList(),
                new LinksDTO(
                    context.requestUri(),
                    null,
                    null,
                    null,
                    null),
                new MetaDTO(
                    Nulls.get(call1, v -> v.total()),
                    null /* TODO: totalPages obrigatório sem origem */,
                    context.now()));
    }

    /** Corpo da resposta de accountsGetAccountsAccountIdBalances. */
    public ResponseAccountBalancesDTO accountsGetAccountsAccountIdBalances(RequestContext context, SaldosDTO call1) {
        return new ResponseAccountBalancesDTO(
                new AccountBalancesDataDTO(
                    new AccountBalancesDataAvailableAmountDTO(
                        Nulls.get(Nulls.get(call1, v -> v.disponivel()), v -> v.valor()),
                        Nulls.get(Nulls.get(call1, v -> v.disponivel()), v -> v.moeda())),
                    new AccountBalancesDataBlockedAmountDTO(
                        Nulls.get(Nulls.get(call1, v -> v.bloqueado()), v -> v.valor()),
                        Nulls.get(Nulls.get(call1, v -> v.bloqueado()), v -> v.moeda())),
                    new AccountBalancesDataAutomaticallyInvestedAmountDTO(
                        Nulls.get(Nulls.get(call1, v -> v.investido()), v -> v.valor()),
                        Nulls.get(Nulls.get(call1, v -> v.investido()), v -> v.moeda())),
                    Nulls.get(call1, v -> v.atualizadoEm()),
                    null),
                new LinksDTO(
                    context.requestUri(),
                    null,
                    null,
                    null,
                    null),
                new MetaDTO(
                    null /* TODO: totalRecords obrigatório sem origem */,
                    null /* TODO: totalPages obrigatório sem origem */,
                    context.now()));
    }
}
