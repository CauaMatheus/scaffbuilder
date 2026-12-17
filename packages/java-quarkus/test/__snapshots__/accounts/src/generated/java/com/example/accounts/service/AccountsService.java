// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.service;

import com.example.accounts.api.params.AccountsGetAccountsAccountIdBalancesParams;
import com.example.accounts.api.params.AccountsGetAccountsAccountIdOverdraftLimitsParams;
import com.example.accounts.api.params.AccountsGetAccountsAccountIdParams;
import com.example.accounts.api.params.AccountsGetAccountsAccountIdReservedBalancesParams;
import com.example.accounts.api.params.AccountsGetAccountsAccountIdTransactionsCurrentParams;
import com.example.accounts.api.params.AccountsGetAccountsAccountIdTransactionsParams;
import com.example.accounts.api.params.AccountsGetAccountsParams;
import com.example.accounts.client.corebancario.CoreBancarioClient;
import com.example.accounts.client.corebancario.CoreBancarioErrors;
import com.example.accounts.dto.clients.corebancario.ContaDTO;
import com.example.accounts.dto.clients.corebancario.ListaContasDTO;
import com.example.accounts.dto.clients.corebancario.SaldosDTO;
import com.example.accounts.dto.server.accounts.AccountDataDTO;
import com.example.accounts.dto.server.accounts.ResponseAccountIdentificationDTO;
import com.example.accounts.dto.server.accounts.ResponseAccountListDTO;
import com.example.accounts.dto.server.balances.ResponseAccountBalancesDTO;
import com.example.accounts.dto.server.common.transactions_transactionscurrent.ResponseAccountTransactionsDTO;
import com.example.accounts.dto.server.overdraftlimits.ResponseAccountOverdraftLimitsDTO;
import com.example.accounts.dto.server.reservedbalances.ResponseReservedBalancesDTO;
import com.example.accounts.mapper.AccountsMapper;
import com.example.accounts.shared.ApiException;
import com.example.accounts.shared.CallInfo;
import com.example.accounts.shared.Calls;
import com.example.accounts.shared.JsonStreams;
import com.example.accounts.shared.Nulls;
import com.example.accounts.shared.OutputValidator;
import com.example.accounts.shared.RequestContext;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.core.StreamingOutput;
import java.io.InputStream;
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

    @Inject
    JsonStreams jsonStreams;

    public RestResponse<StreamingOutput> accountsGetAccounts(RequestContext context, AccountsGetAccountsParams params) {
        // Etapa 1
        InputStream call1Stream = callSecondary(ACCOUNTS_GET_ACCOUNTS_CALL_1, CoreBancarioErrors::failure, () -> coreBancario.listarContasStream(context.scope("consentId"), null));

        // Resposta com streaming (D30): os itens de contas (call-1) são lidos, mapeados e escritos
        // um a um, sem montar a lista em memória. Depois do primeiro byte, uma falha interrompe a resposta.
        StreamingOutput streamed = output -> {
            try (JsonStreams.Reader reader = jsonStreams.reader(call1Stream, CoreBancarioErrors::failure, "contas");
                    JsonStreams.Writer writer = jsonStreams.writer(output, "data")) {
                reader.forEach(ContaDTO.class, item -> {
                    AccountDataDTO mapped = hooks.accountsGetAccountsItem(context, params, mapper.accountsGetAccountsItem(item));
                    if (mapped != null) {
                        writer.write(outputValidator.check(mapped));
                    }
                });
                ListaContasDTO call1 = reader.rest(ListaContasDTO.class);
                ResponseAccountListDTO result = mapper.accountsGetAccounts(context, call1);
                writer.finish(outputValidator.checkExcept(hooks.accountsGetAccounts(context, params, result), "data"));
            }
        };
        // TODO: o header obrigatório x-v não tem origem
        return RestResponse.ResponseBuilder.ok(streamed)
                .header("x-fapi-interaction-id", Nulls.get(params.xFapiInteractionId(), v -> v.toString()))
                .build();
    }

    public RestResponse<ResponseAccountIdentificationDTO> accountsGetAccountsAccountId(RequestContext context, AccountsGetAccountsAccountIdParams params) {
        return hooks.accountsGetAccountsAccountId(context, params);
    }

    public RestResponse<ResponseAccountBalancesDTO> accountsGetAccountsAccountIdBalances(RequestContext context, AccountsGetAccountsAccountIdBalancesParams params) {
        // Etapa 1
        SaldosDTO call1 = callSecondary(ACCOUNTS_GET_ACCOUNTS_ACCOUNT_ID_BALANCES_CALL_1, CoreBancarioErrors::failure, () -> coreBancario.consultarSaldos(params.accountId()));

        ResponseAccountBalancesDTO result = mapper.accountsGetAccountsAccountIdBalances(context, call1);
        result = outputValidator.check(hooks.accountsGetAccountsAccountIdBalances(context, params, result));
        // TODO: o header obrigatório x-v não tem origem
        return RestResponse.ResponseBuilder.ok(result)
                .header("x-fapi-interaction-id", Nulls.get(params.xFapiInteractionId(), v -> v.toString()))
                .build();
    }

    public RestResponse<ResponseAccountTransactionsDTO> accountsGetAccountsAccountIdTransactions(RequestContext context, AccountsGetAccountsAccountIdTransactionsParams params) {
        return hooks.accountsGetAccountsAccountIdTransactions(context, params);
    }

    public RestResponse<ResponseAccountTransactionsDTO> accountsGetAccountsAccountIdTransactionsCurrent(RequestContext context, AccountsGetAccountsAccountIdTransactionsCurrentParams params) {
        return hooks.accountsGetAccountsAccountIdTransactionsCurrent(context, params);
    }

    public RestResponse<ResponseAccountOverdraftLimitsDTO> accountsGetAccountsAccountIdOverdraftLimits(RequestContext context, AccountsGetAccountsAccountIdOverdraftLimitsParams params) {
        return hooks.accountsGetAccountsAccountIdOverdraftLimits(context, params);
    }

    public RestResponse<ResponseReservedBalancesDTO> accountsGetAccountsAccountIdReservedBalances(RequestContext context, AccountsGetAccountsAccountIdReservedBalancesParams params) {
        return hooks.accountsGetAccountsAccountIdReservedBalances(context, params);
    }

    /** Executa uma chamada a uma secundária com os hooks antes e depois (D4) e a tradução de erros (D23). */
    private <T> T callSecondary(CallInfo info, Function<RuntimeException, ApiException> errors, Supplier<T> call) {
        hooks.beforeCall(info);
        T response = Calls.run(call, errors);
        return hooks.afterCall(info, response);
    }
}
