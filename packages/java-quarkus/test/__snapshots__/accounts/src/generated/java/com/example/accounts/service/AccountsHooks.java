// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.service;

import com.example.accounts.dto.server.accounts.ResponseAccountIdentificationDTO;
import com.example.accounts.dto.server.accounts.ResponseAccountListDTO;
import com.example.accounts.dto.server.balances.ResponseAccountBalancesDTO;
import com.example.accounts.dto.server.common.transactions_transactionscurrent.EnumCreditDebitIndicator;
import com.example.accounts.dto.server.common.transactions_transactionscurrent.ResponseAccountTransactionsDTO;
import com.example.accounts.dto.server.overdraftlimits.ResponseAccountOverdraftLimitsDTO;
import com.example.accounts.dto.server.reservedbalances.ResponseReservedBalancesDTO;
import com.example.accounts.shared.ApiException;
import com.example.accounts.shared.CallInfo;
import com.example.accounts.shared.RequestContext;
import java.time.LocalDate;
import java.util.UUID;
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

    /** Antes de devolver a resposta de accountsGetAccounts; pode trocar o corpo. */
    default ResponseAccountListDTO accountsGetAccounts(RequestContext context, ResponseAccountListDTO response) {
        return response;
    }

    /**
     * accountsGetAccountsAccountId não tem fluxo no scaffbuilder e responde 501 (D11). Implemente aqui,
     * num bean em src/main, ou desenhe o fluxo e gere de novo.
     */
    default RestResponse<ResponseAccountIdentificationDTO> accountsGetAccountsAccountId(
            RequestContext context,
            String xFapiAuthDate,
            String xFapiCustomerIpAddress,
            UUID xFapiInteractionId,
            String xCustomerUserAgent,
            String accountId) {
        throw ApiException.notImplemented("accountsGetAccountsAccountId");
    }

    /** Antes de devolver a resposta de accountsGetAccountsAccountIdBalances; pode trocar o corpo. */
    default ResponseAccountBalancesDTO accountsGetAccountsAccountIdBalances(RequestContext context, ResponseAccountBalancesDTO response) {
        return response;
    }

    /**
     * accountsGetAccountsAccountIdTransactions não tem fluxo no scaffbuilder e responde 501 (D11). Implemente aqui,
     * num bean em src/main, ou desenhe o fluxo e gere de novo.
     */
    default RestResponse<ResponseAccountTransactionsDTO> accountsGetAccountsAccountIdTransactions(
            RequestContext context,
            String xFapiAuthDate,
            String xFapiCustomerIpAddress,
            UUID xFapiInteractionId,
            String xCustomerUserAgent,
            String accountId,
            Integer page,
            Integer pageSize,
            LocalDate fromBookingDate,
            LocalDate toBookingDate,
            EnumCreditDebitIndicator creditDebitIndicator,
            String paginationKey) {
        throw ApiException.notImplemented("accountsGetAccountsAccountIdTransactions");
    }

    /**
     * accountsGetAccountsAccountIdTransactionsCurrent não tem fluxo no scaffbuilder e responde 501 (D11). Implemente aqui,
     * num bean em src/main, ou desenhe o fluxo e gere de novo.
     */
    default RestResponse<ResponseAccountTransactionsDTO> accountsGetAccountsAccountIdTransactionsCurrent(
            RequestContext context,
            String xFapiAuthDate,
            String xFapiCustomerIpAddress,
            UUID xFapiInteractionId,
            String xCustomerUserAgent,
            String accountId,
            Integer page,
            Integer pageSize,
            LocalDate fromBookingDate,
            LocalDate toBookingDate,
            EnumCreditDebitIndicator creditDebitIndicator,
            String paginationKey) {
        throw ApiException.notImplemented("accountsGetAccountsAccountIdTransactionsCurrent");
    }

    /**
     * accountsGetAccountsAccountIdOverdraftLimits não tem fluxo no scaffbuilder e responde 501 (D11). Implemente aqui,
     * num bean em src/main, ou desenhe o fluxo e gere de novo.
     */
    default RestResponse<ResponseAccountOverdraftLimitsDTO> accountsGetAccountsAccountIdOverdraftLimits(
            RequestContext context,
            String xFapiAuthDate,
            String xFapiCustomerIpAddress,
            UUID xFapiInteractionId,
            String xCustomerUserAgent,
            String accountId) {
        throw ApiException.notImplemented("accountsGetAccountsAccountIdOverdraftLimits");
    }

    /**
     * accountsGetAccountsAccountIdReservedBalances não tem fluxo no scaffbuilder e responde 501 (D11). Implemente aqui,
     * num bean em src/main, ou desenhe o fluxo e gere de novo.
     */
    default RestResponse<ResponseReservedBalancesDTO> accountsGetAccountsAccountIdReservedBalances(
            RequestContext context,
            String xFapiAuthDate,
            String xFapiCustomerIpAddress,
            UUID xFapiInteractionId,
            String xCustomerUserAgent,
            String accountId,
            Integer page,
            Integer pageSize) {
        throw ApiException.notImplemented("accountsGetAccountsAccountIdReservedBalances");
    }
}
