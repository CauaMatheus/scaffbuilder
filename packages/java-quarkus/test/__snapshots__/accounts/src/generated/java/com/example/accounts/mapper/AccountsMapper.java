// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.mapper;

import com.example.accounts.dto.clients.corebancario.ContaDTO;
import com.example.accounts.dto.clients.corebancario.ListaContasDTO;
import com.example.accounts.dto.clients.corebancario.SaldosDTO;
import com.example.accounts.dto.clients.corebancario.TipoConta;
import com.example.accounts.dto.server.accounts.AccountDataDTO;
import com.example.accounts.dto.server.accounts.EnumAccountType;
import com.example.accounts.dto.server.accounts.ResponseAccountListDTO;
import com.example.accounts.dto.server.balances.AccountBalancesDataAutomaticallyInvestedAmountDTO;
import com.example.accounts.dto.server.balances.AccountBalancesDataAvailableAmountDTO;
import com.example.accounts.dto.server.balances.AccountBalancesDataBlockedAmountDTO;
import com.example.accounts.dto.server.balances.AccountBalancesDataDTO;
import com.example.accounts.dto.server.balances.ResponseAccountBalancesDTO;
import com.example.accounts.dto.server.common.LinksDTO;
import com.example.accounts.dto.server.common.MetaDTO;
import com.example.accounts.shared.Nulls;
import com.example.accounts.shared.RequestContext;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.List;

/**
 * Mapeamento entre os campos dos endpoints do grupo Accounts, como desenhado no canvas.
 */
@ApplicationScoped
public class AccountsMapper {

    /** Um item de data na resposta de accountsGetAccounts, escrito com streaming (D30). */
    public AccountDataDTO accountsGetAccountsItem(ContaDTO item) {
        return new AccountDataDTO(
                Nulls.get(Nulls.get(item, v -> v.instituicao()), v -> v.nome()),
                Nulls.get(Nulls.get(item, v -> v.instituicao()), v -> v.cnpj()),
                AccountsMapper.accountsGetAccountsTransform1(Nulls.get(item, v -> v.tipo())),
                Nulls.get(Nulls.get(item, v -> v.instituicao()), v -> v.compe()),
                Nulls.get(item, v -> v.agencia()),
                Nulls.get(item, v -> v.numero()),
                Nulls.get(item, v -> v.digito()),
                Nulls.get(item, v -> v.id()));
    }

    /** Corpo da resposta de accountsGetAccounts sem a lista data, que é escrita com streaming (D30). */
    public ResponseAccountListDTO accountsGetAccounts(RequestContext context, ListaContasDTO call1) {
        return new ResponseAccountListDTO(
                List.of(),
                new LinksDTO(
                    context.requestUri(),
                    null,
                    null,
                    null,
                    null),
                new MetaDTO(
                    Nulls.get(call1, v -> v.total()),
                    1,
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
                    1,
                    1,
                    context.now()));
    }

    /** Tabela de valores de transform-1 em accountsGetAccounts (D42). */
    public static EnumAccountType accountsGetAccountsTransform1(TipoConta value) {
        if (value == null) {
            return null;
        }
        return switch (value) {
            case CORRENTE -> EnumAccountType.CONTA_DEPOSITO_A_VISTA;
            case POUPANCA -> EnumAccountType.CONTA_POUPANCA;
            case PAGAMENTO -> EnumAccountType.CONTA_PAGAMENTO_PRE_PAGA;
        };
    }
}
