// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.service;

import com.example.accounts.api.params.AccountsGetAccountsAccountIdBalancesParams;
import com.example.accounts.api.params.AccountsGetAccountsAccountIdOverdraftLimitsParams;
import com.example.accounts.api.params.AccountsGetAccountsAccountIdParams;
import com.example.accounts.api.params.AccountsGetAccountsAccountIdReservedBalancesParams;
import com.example.accounts.api.params.AccountsGetAccountsAccountIdTransactionsCurrentParams;
import com.example.accounts.api.params.AccountsGetAccountsAccountIdTransactionsParams;
import com.example.accounts.api.params.AccountsGetAccountsParams;
import com.example.accounts.dto.server.accounts.AccountDataDTO;
import com.example.accounts.dto.server.accounts.ResponseAccountIdentificationDTO;
import com.example.accounts.dto.server.accounts.ResponseAccountListDTO;
import com.example.accounts.dto.server.balances.ResponseAccountBalancesDTO;
import com.example.accounts.dto.server.common.transactions_transactionscurrent.ResponseAccountTransactionsDTO;
import com.example.accounts.dto.server.overdraftlimits.ResponseAccountOverdraftLimitsDTO;
import com.example.accounts.dto.server.reservedbalances.ResponseReservedBalancesDTO;
import com.example.accounts.shared.ApiException;
import com.example.accounts.shared.CallInfo;
import com.example.accounts.shared.RequestContext;
import org.jboss.resteasy.reactive.RestResponse;

/**
 * Pontos de extensão dos endpoints do grupo Accounts (D4). Para usar, crie em
 * src/main um bean {@code @ApplicationScoped} que implemente esta interface e sobrescreva só os
 * métodos que precisar; ele substitui o {@link DefaultAccountsHooks}.
 */
public interface AccountsHooks {

    /** Antes de cada chamada a uma secundária. */
    default void beforeCall(CallInfo call) {
    }

    /** Depois de cada chamada a uma secundária; pode trocar a resposta. */
    default <T> T afterCall(CallInfo call, T response) {
        return response;
    }

    /** Cada item de data na resposta de accountsGetAccounts, antes de ser escrito (streaming, D30); devolva null para descartar o item. */
    default AccountDataDTO accountsGetAccountsItem(
            RequestContext context,
            AccountsGetAccountsParams params,
            AccountDataDTO item) {
        return item;
    }

    /**
     * Antes de escrever o resto da resposta de accountsGetAccounts; pode trocar o corpo. Com streaming
     * (D30), a lista data chega vazia: cada item já passou por accountsGetAccountsItem.
     */
    default ResponseAccountListDTO accountsGetAccounts(
            RequestContext context,
            AccountsGetAccountsParams params,
            ResponseAccountListDTO response) {
        return response;
    }

    /**
     * accountsGetAccountsAccountId não tem fluxo no scaffbuilder e responde 501 (D11). Implemente aqui,
     * num bean em src/main, ou desenhe o fluxo e gere de novo.
     */
    default RestResponse<ResponseAccountIdentificationDTO> accountsGetAccountsAccountId(RequestContext context, AccountsGetAccountsAccountIdParams params) {
        throw ApiException.notImplemented("accountsGetAccountsAccountId");
    }

    /** Antes de devolver a resposta de accountsGetAccountsAccountIdBalances; pode trocar o corpo. */
    default ResponseAccountBalancesDTO accountsGetAccountsAccountIdBalances(
            RequestContext context,
            AccountsGetAccountsAccountIdBalancesParams params,
            ResponseAccountBalancesDTO response) {
        return response;
    }

    /**
     * accountsGetAccountsAccountIdTransactions não tem fluxo no scaffbuilder e responde 501 (D11). Implemente aqui,
     * num bean em src/main, ou desenhe o fluxo e gere de novo.
     */
    default RestResponse<ResponseAccountTransactionsDTO> accountsGetAccountsAccountIdTransactions(RequestContext context, AccountsGetAccountsAccountIdTransactionsParams params) {
        throw ApiException.notImplemented("accountsGetAccountsAccountIdTransactions");
    }

    /**
     * accountsGetAccountsAccountIdTransactionsCurrent não tem fluxo no scaffbuilder e responde 501 (D11). Implemente aqui,
     * num bean em src/main, ou desenhe o fluxo e gere de novo.
     */
    default RestResponse<ResponseAccountTransactionsDTO> accountsGetAccountsAccountIdTransactionsCurrent(RequestContext context, AccountsGetAccountsAccountIdTransactionsCurrentParams params) {
        throw ApiException.notImplemented("accountsGetAccountsAccountIdTransactionsCurrent");
    }

    /**
     * accountsGetAccountsAccountIdOverdraftLimits não tem fluxo no scaffbuilder e responde 501 (D11). Implemente aqui,
     * num bean em src/main, ou desenhe o fluxo e gere de novo.
     */
    default RestResponse<ResponseAccountOverdraftLimitsDTO> accountsGetAccountsAccountIdOverdraftLimits(RequestContext context, AccountsGetAccountsAccountIdOverdraftLimitsParams params) {
        throw ApiException.notImplemented("accountsGetAccountsAccountIdOverdraftLimits");
    }

    /**
     * accountsGetAccountsAccountIdReservedBalances não tem fluxo no scaffbuilder e responde 501 (D11). Implemente aqui,
     * num bean em src/main, ou desenhe o fluxo e gere de novo.
     */
    default RestResponse<ResponseReservedBalancesDTO> accountsGetAccountsAccountIdReservedBalances(RequestContext context, AccountsGetAccountsAccountIdReservedBalancesParams params) {
        throw ApiException.notImplemented("accountsGetAccountsAccountIdReservedBalances");
    }
}
