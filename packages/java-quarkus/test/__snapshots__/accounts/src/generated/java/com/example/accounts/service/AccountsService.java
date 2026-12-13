// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.service;

import com.example.accounts.client.corebancario.CoreBancarioClient;
import com.example.accounts.client.corebancario.CoreBancarioErrors;
import com.example.accounts.dto.clients.corebancario.ListaContasDTO;
import com.example.accounts.dto.clients.corebancario.SaldosDTO;
import com.example.accounts.dto.server.accounts.EnumAccountType;
import com.example.accounts.dto.server.accounts.ResponseAccountIdentificationDTO;
import com.example.accounts.dto.server.accounts.ResponseAccountListDTO;
import com.example.accounts.dto.server.balances.ResponseAccountBalancesDTO;
import com.example.accounts.dto.server.common.transactions_transactionscurrent.EnumCreditDebitIndicator;
import com.example.accounts.dto.server.common.transactions_transactionscurrent.ResponseAccountTransactionsDTO;
import com.example.accounts.dto.server.overdraftlimits.ResponseAccountOverdraftLimitsDTO;
import com.example.accounts.dto.server.reservedbalances.ResponseReservedBalancesDTO;
import com.example.accounts.mapper.AccountsMapper;
import com.example.accounts.shared.ApiException;
import com.example.accounts.shared.CallInfo;
import com.example.accounts.shared.Calls;
import com.example.accounts.shared.Nulls;
import com.example.accounts.shared.OutputValidator;
import com.example.accounts.shared.RequestContext;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.LocalDate;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;
import org.eclipse.microprofile.rest.client.inject.RestClient;
import org.jboss.resteasy.reactive.RestResponse;

/**
 * Orquestra as chamadas dos endpoints do grupo Accounts (D6, D9, D16). Para mudar o
 * comportamento sem editar este arquivo, use o AccountsHooks.
 */
@ApplicationScoped
public class AccountsService {

    private static final CallInfo ACCOUNTS_GET_ACCOUNTS_CALL_1 = new CallInfo("accountsGetAccounts", "call-1", "core-bancario", "listarContas");
    private static final CallInfo ACCOUNTS_GET_ACCOUNTS_ACCOUNT_ID_BALANCES_CALL_1 = new CallInfo("accountsGetAccountsAccountIdBalances", "call-1", "core-bancario", "consultarSaldos");

    @Inject
    @RestClient
    CoreBancarioClient coreBancario;

    @Inject
    AccountsMapper mapper;

    @Inject
    AccountsHooks hooks;

    @Inject
    OutputValidator outputValidator;

    public RestResponse<ResponseAccountListDTO> accountsGetAccounts(
            RequestContext context,
            String xFapiAuthDate,
            String xFapiCustomerIpAddress,
            UUID xFapiInteractionId,
            String xCustomerUserAgent,
            Integer page,
            Integer pageSize,
            EnumAccountType accountType,
            String paginationKey) {
        // Etapa 1
        ListaContasDTO call1 = callSecondary(ACCOUNTS_GET_ACCOUNTS_CALL_1, CoreBancarioErrors::failure, () -> coreBancario.listarContas(context.scope("consentId"), null));

        ResponseAccountListDTO result = mapper.accountsGetAccounts(context, call1);
        result = outputValidator.check(hooks.accountsGetAccounts(context, result));
        // TODO: o header obrigatório x-v não tem origem
        return RestResponse.ResponseBuilder.ok(result)
                .header("x-fapi-interaction-id", Nulls.get(xFapiInteractionId, v -> v.toString()))
                .build();
    }

    public RestResponse<ResponseAccountIdentificationDTO> accountsGetAccountsAccountId(
            RequestContext context,
            String xFapiAuthDate,
            String xFapiCustomerIpAddress,
            UUID xFapiInteractionId,
            String xCustomerUserAgent,
            String accountId) {
        return hooks.accountsGetAccountsAccountId(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId);
    }

    public RestResponse<ResponseAccountBalancesDTO> accountsGetAccountsAccountIdBalances(
            RequestContext context,
            String xFapiAuthDate,
            String xFapiCustomerIpAddress,
            UUID xFapiInteractionId,
            String xCustomerUserAgent,
            String accountId) {
        // Etapa 1
        SaldosDTO call1 = callSecondary(ACCOUNTS_GET_ACCOUNTS_ACCOUNT_ID_BALANCES_CALL_1, CoreBancarioErrors::failure, () -> coreBancario.consultarSaldos(accountId));

        ResponseAccountBalancesDTO result = mapper.accountsGetAccountsAccountIdBalances(context, call1);
        result = outputValidator.check(hooks.accountsGetAccountsAccountIdBalances(context, result));
        // TODO: o header obrigatório x-v não tem origem
        return RestResponse.ResponseBuilder.ok(result)
                .header("x-fapi-interaction-id", Nulls.get(xFapiInteractionId, v -> v.toString()))
                .build();
    }

    public RestResponse<ResponseAccountTransactionsDTO> accountsGetAccountsAccountIdTransactions(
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
        return hooks.accountsGetAccountsAccountIdTransactions(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId, page, pageSize, fromBookingDate, toBookingDate, creditDebitIndicator, paginationKey);
    }

    public RestResponse<ResponseAccountTransactionsDTO> accountsGetAccountsAccountIdTransactionsCurrent(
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
        return hooks.accountsGetAccountsAccountIdTransactionsCurrent(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId, page, pageSize, fromBookingDate, toBookingDate, creditDebitIndicator, paginationKey);
    }

    public RestResponse<ResponseAccountOverdraftLimitsDTO> accountsGetAccountsAccountIdOverdraftLimits(
            RequestContext context,
            String xFapiAuthDate,
            String xFapiCustomerIpAddress,
            UUID xFapiInteractionId,
            String xCustomerUserAgent,
            String accountId) {
        return hooks.accountsGetAccountsAccountIdOverdraftLimits(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId);
    }

    public RestResponse<ResponseReservedBalancesDTO> accountsGetAccountsAccountIdReservedBalances(
            RequestContext context,
            String xFapiAuthDate,
            String xFapiCustomerIpAddress,
            UUID xFapiInteractionId,
            String xCustomerUserAgent,
            String accountId,
            Integer page,
            Integer pageSize) {
        return hooks.accountsGetAccountsAccountIdReservedBalances(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId, page, pageSize);
    }

    /** Executa uma chamada a uma secundária com os hooks antes e depois (D4) e a tradução de erros (D23). */
    private <T> T callSecondary(CallInfo info, Function<RuntimeException, ApiException> errors, Supplier<T> call) {
        hooks.beforeCall(info);
        T response = Calls.run(call, errors);
        return hooks.afterCall(info, response);
    }
}
