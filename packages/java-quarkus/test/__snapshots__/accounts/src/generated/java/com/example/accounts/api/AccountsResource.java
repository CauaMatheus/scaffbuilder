// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.api;

import com.example.accounts.api.params.AccountsGetAccountsAccountIdBalancesParams;
import com.example.accounts.api.params.AccountsGetAccountsAccountIdOverdraftLimitsParams;
import com.example.accounts.api.params.AccountsGetAccountsAccountIdParams;
import com.example.accounts.api.params.AccountsGetAccountsAccountIdReservedBalancesParams;
import com.example.accounts.api.params.AccountsGetAccountsAccountIdTransactionsCurrentParams;
import com.example.accounts.api.params.AccountsGetAccountsAccountIdTransactionsParams;
import com.example.accounts.api.params.AccountsGetAccountsParams;
import com.example.accounts.dto.server.accounts.ResponseAccountIdentificationDTO;
import com.example.accounts.dto.server.accounts.ResponseAccountListDTO;
import com.example.accounts.dto.server.balances.ResponseAccountBalancesDTO;
import com.example.accounts.dto.server.common.transactions_transactionscurrent.ResponseAccountTransactionsDTO;
import com.example.accounts.dto.server.overdraftlimits.ResponseAccountOverdraftLimitsDTO;
import com.example.accounts.dto.server.reservedbalances.ResponseReservedBalancesDTO;
import com.example.accounts.service.AccountsService;
import com.example.accounts.shared.RequestContext;
import com.example.accounts.shared.RequestContexts;
import com.example.accounts.shared.Scopes;
import io.quarkus.security.Authenticated;
import io.smallrye.common.annotation.RunOnVirtualThread;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.ws.rs.BeanParam;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.UriInfo;
import java.util.Map;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirementsSet;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
import org.jboss.resteasy.reactive.RestResponse;

/**
 * Endpoints do grupo Accounts de API Accounts - Open Finance Brasil. Validam a entrada (D36), conferem os
 * escopos do token (D12) e delegam ao AccountsService.
 */
@Path("/")
@RunOnVirtualThread
public class AccountsResource {

    @Inject
    AccountsService service;

    @Inject
    RequestContexts requestContexts;

    @Inject
    Scopes scopes;

    @GET
    @Path("/accounts")
    @Produces(MediaType.APPLICATION_JSON)
    @Authenticated
    @Operation(
        operationId = "accountsGetAccounts",
        summary = "Obtém a lista de contas consentidas pelo cliente.",
        description = "Método para obter a lista de contas depósito à vista, poupança e pagamento pré-pagas mantidas pelo cliente na instituição transmissora e para as quais ele tenha fornecido consentimento."
    )
    @Tag(name = "Accounts")
    @SecurityRequirementsSet({
        @SecurityRequirement(name = "OpenId", scopes = "openid"),
        @SecurityRequirement(name = "OAuth2Security", scopes = {"consent:consentId", "accounts"})
    })
    @APIResponse(responseCode = "200", ref = "OKResponseAccountList")
    @APIResponse(responseCode = "400", ref = "BadRequestMetaSingle")
    @APIResponse(responseCode = "401", ref = "UnauthorizedMetaSingle")
    @APIResponse(responseCode = "403", ref = "ForbiddenMetaSingle")
    @APIResponse(responseCode = "404", ref = "NotFoundMetaSingle")
    @APIResponse(responseCode = "405", ref = "MethodNotAllowedMetaSingle")
    @APIResponse(responseCode = "406", ref = "NotAcceptableMetaSingle")
    @APIResponse(responseCode = "422", ref = "UnprocessableEntityMetaSingle")
    @APIResponse(responseCode = "423", ref = "LockedMetaSingle")
    @APIResponse(responseCode = "429", ref = "TooManyRequestsMetaSingle")
    @APIResponse(responseCode = "500", ref = "InternalServerErrorMetaSingle")
    @APIResponse(responseCode = "504", ref = "GatewayTimeoutMetaSingle")
    @APIResponse(responseCode = "529", ref = "SiteIsOverloadedMetaSingle")
    @APIResponse(responseCode = "default", ref = "DefaultMetaSingle")
    public RestResponse<ResponseAccountListDTO> accountsGetAccounts(
            @Valid @BeanParam AccountsGetAccountsParams params,
            @Context UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccounts(
                context,
                params.xFapiAuthDate(),
                params.xFapiCustomerIpAddress(),
                params.xFapiInteractionId(),
                params.xCustomerUserAgent(),
                params.page(),
                params.pageSize(),
                params.accountType(),
                params.paginationKey());
    }

    @GET
    @Path("/accounts/{accountId}")
    @Produces(MediaType.APPLICATION_JSON)
    @Authenticated
    @Operation(
        operationId = "accountsGetAccountsAccountId",
        summary = "Obtém os dados de identificação da conta identificada por accountId.",
        description = "Método para obter os dados de identificação da conta de depósito à vista, poupança ou pagamento pré-paga identificada por accountId mantida pelo cliente na instituição transmissora."
    )
    @Tag(name = "Accounts")
    @SecurityRequirementsSet({
        @SecurityRequirement(name = "OpenId", scopes = "openid"),
        @SecurityRequirement(name = "OAuth2Security", scopes = {"consent:consentId", "accounts"})
    })
    @APIResponse(responseCode = "200", ref = "OKResponseAccountIdentification")
    @APIResponse(responseCode = "400", ref = "BadRequestMetaSingle")
    @APIResponse(responseCode = "401", ref = "UnauthorizedMetaSingle")
    @APIResponse(responseCode = "403", ref = "ForbiddenMetaSingle")
    @APIResponse(responseCode = "404", ref = "NotFoundMetaSingle")
    @APIResponse(responseCode = "405", ref = "MethodNotAllowedMetaSingle")
    @APIResponse(responseCode = "406", ref = "NotAcceptableMetaSingle")
    @APIResponse(responseCode = "422", ref = "UnprocessableEntityMetaSingle")
    @APIResponse(responseCode = "423", ref = "LockedMetaSingle")
    @APIResponse(responseCode = "429", ref = "TooManyRequestsMetaSingle")
    @APIResponse(responseCode = "500", ref = "InternalServerErrorMetaSingle")
    @APIResponse(responseCode = "504", ref = "GatewayTimeoutMetaSingle")
    @APIResponse(responseCode = "529", ref = "SiteIsOverloadedMetaSingle")
    @APIResponse(responseCode = "default", ref = "DefaultMetaSingle")
    public RestResponse<ResponseAccountIdentificationDTO> accountsGetAccountsAccountId(
            @Valid @BeanParam AccountsGetAccountsAccountIdParams params,
            @Context UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountId(
                context,
                params.xFapiAuthDate(),
                params.xFapiCustomerIpAddress(),
                params.xFapiInteractionId(),
                params.xCustomerUserAgent(),
                params.accountId());
    }

    @GET
    @Path("/accounts/{accountId}/balances")
    @Produces(MediaType.APPLICATION_JSON)
    @Authenticated
    @Operation(
        operationId = "accountsGetAccountsAccountIdBalances",
        summary = "Obtém os saldos da conta identificada por accountId.",
        description = "Método para obter os saldos da conta de depósito à vista, poupança ou pagamento pré-paga identificada por accountId mantida pelo cliente na instituição transmissora."
    )
    @Tag(name = "Accounts")
    @SecurityRequirementsSet({
        @SecurityRequirement(name = "OpenId", scopes = "openid"),
        @SecurityRequirement(name = "OAuth2Security", scopes = {"consent:consentId", "accounts"})
    })
    @APIResponse(responseCode = "200", ref = "OKResponseAccountBalances")
    @APIResponse(responseCode = "400", ref = "BadRequestMetaSingle")
    @APIResponse(responseCode = "401", ref = "UnauthorizedMetaSingle")
    @APIResponse(responseCode = "403", ref = "ForbiddenMetaSingle")
    @APIResponse(responseCode = "404", ref = "NotFoundMetaSingle")
    @APIResponse(responseCode = "405", ref = "MethodNotAllowedMetaSingle")
    @APIResponse(responseCode = "406", ref = "NotAcceptableMetaSingle")
    @APIResponse(responseCode = "422", ref = "UnprocessableEntityMetaSingle")
    @APIResponse(responseCode = "423", ref = "LockedMetaSingle")
    @APIResponse(responseCode = "429", ref = "TooManyRequestsMetaSingle")
    @APIResponse(responseCode = "500", ref = "InternalServerErrorMetaSingle")
    @APIResponse(responseCode = "504", ref = "GatewayTimeoutMetaSingle")
    @APIResponse(responseCode = "529", ref = "SiteIsOverloadedMetaSingle")
    @APIResponse(responseCode = "default", ref = "DefaultMetaSingle")
    public RestResponse<ResponseAccountBalancesDTO> accountsGetAccountsAccountIdBalances(
            @Valid @BeanParam AccountsGetAccountsAccountIdBalancesParams params,
            @Context UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountIdBalances(
                context,
                params.xFapiAuthDate(),
                params.xFapiCustomerIpAddress(),
                params.xFapiInteractionId(),
                params.xCustomerUserAgent(),
                params.accountId());
    }

    @GET
    @Path("/accounts/{accountId}/transactions")
    @Produces(MediaType.APPLICATION_JSON)
    @Authenticated
    @Operation(
        operationId = "accountsGetAccountsAccountIdTransactions",
        summary = "Obtém a lista de transações da conta identificada por accountId.",
        description = "Método para obter a lista de transações da conta de depósito à vista, poupança ou pagamento pré-paga, identificada por accountId mantida pelo cliente na instituição transmissora. É permitida uma consulta máxima que se estenda em 12 meses no passado mais 12 meses no futuro. A lista deve ser ordenada da transação mais recente para a mais antiga."
    )
    @Tag(name = "Accounts")
    @SecurityRequirementsSet({
        @SecurityRequirement(name = "OpenId", scopes = "openid"),
        @SecurityRequirement(name = "OAuth2Security", scopes = {"consent:consentId", "accounts"})
    })
    @APIResponse(responseCode = "200", ref = "OKResponseAccountTransactions")
    @APIResponse(responseCode = "400", ref = "BadRequestMetaSingle")
    @APIResponse(responseCode = "401", ref = "UnauthorizedMetaSingle")
    @APIResponse(responseCode = "403", ref = "ForbiddenMetaSingle")
    @APIResponse(responseCode = "404", ref = "NotFoundMetaSingle")
    @APIResponse(responseCode = "405", ref = "MethodNotAllowedMetaSingle")
    @APIResponse(responseCode = "406", ref = "NotAcceptableMetaSingle")
    @APIResponse(responseCode = "422", ref = "UnprocessableEntityMetaSingle")
    @APIResponse(responseCode = "423", ref = "LockedMetaSingle")
    @APIResponse(responseCode = "429", ref = "TooManyRequestsMetaSingle")
    @APIResponse(responseCode = "500", ref = "InternalServerErrorMetaSingle")
    @APIResponse(responseCode = "504", ref = "GatewayTimeoutMetaSingle")
    @APIResponse(responseCode = "529", ref = "SiteIsOverloadedMetaSingle")
    @APIResponse(responseCode = "default", ref = "DefaultMetaSingle")
    public RestResponse<ResponseAccountTransactionsDTO> accountsGetAccountsAccountIdTransactions(
            @Valid @BeanParam AccountsGetAccountsAccountIdTransactionsParams params,
            @Context UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountIdTransactions(
                context,
                params.xFapiAuthDate(),
                params.xFapiCustomerIpAddress(),
                params.xFapiInteractionId(),
                params.xCustomerUserAgent(),
                params.accountId(),
                params.page(),
                params.pageSize(),
                params.fromBookingDate(),
                params.toBookingDate(),
                params.creditDebitIndicator(),
                params.paginationKey());
    }

    @GET
    @Path("/accounts/{accountId}/transactions-current")
    @Produces(MediaType.APPLICATION_JSON)
    @Authenticated
    @Operation(
        operationId = "accountsGetAccountsAccountIdTransactionsCurrent",
        summary = "Obtém a lista de transações recentes (últimos 7 dias) da conta identificada por accountId.",
        description = "Método para obter a lista de transações da conta de depósito à vista, poupança ou pagamento pré-paga, identificada por accountId mantida pelo cliente na instituição transmissora. É permitida uma consulta máxima que se estenda em 7 dias no passado mais 12 meses no futuro. A lista deve ser ordenada da transação mais recente para a mais antiga."
    )
    @Tag(name = "Accounts")
    @SecurityRequirementsSet({
        @SecurityRequirement(name = "OpenId", scopes = "openid"),
        @SecurityRequirement(name = "OAuth2Security", scopes = {"consent:consentId", "accounts"})
    })
    @APIResponse(responseCode = "200", ref = "OKResponseAccountTransactions")
    @APIResponse(responseCode = "400", ref = "BadRequestMetaSingle")
    @APIResponse(responseCode = "401", ref = "UnauthorizedMetaSingle")
    @APIResponse(responseCode = "403", ref = "ForbiddenMetaSingle")
    @APIResponse(responseCode = "404", ref = "NotFoundMetaSingle")
    @APIResponse(responseCode = "405", ref = "MethodNotAllowedMetaSingle")
    @APIResponse(responseCode = "406", ref = "NotAcceptableMetaSingle")
    @APIResponse(responseCode = "422", ref = "UnprocessableEntityMetaSingle")
    @APIResponse(responseCode = "423", ref = "LockedMetaSingle")
    @APIResponse(responseCode = "429", ref = "TooManyRequestsMetaSingle")
    @APIResponse(responseCode = "500", ref = "InternalServerErrorMetaSingle")
    @APIResponse(responseCode = "504", ref = "GatewayTimeoutMetaSingle")
    @APIResponse(responseCode = "529", ref = "SiteIsOverloadedMetaSingle")
    @APIResponse(responseCode = "default", ref = "DefaultMetaSingle")
    public RestResponse<ResponseAccountTransactionsDTO> accountsGetAccountsAccountIdTransactionsCurrent(
            @Valid @BeanParam AccountsGetAccountsAccountIdTransactionsCurrentParams params,
            @Context UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountIdTransactionsCurrent(
                context,
                params.xFapiAuthDate(),
                params.xFapiCustomerIpAddress(),
                params.xFapiInteractionId(),
                params.xCustomerUserAgent(),
                params.accountId(),
                params.page(),
                params.pageSize(),
                params.fromBookingDate(),
                params.toBookingDate(),
                params.creditDebitIndicator(),
                params.paginationKey());
    }

    @GET
    @Path("/accounts/{accountId}/overdraft-limits")
    @Produces(MediaType.APPLICATION_JSON)
    @Authenticated
    @Operation(
        operationId = "accountsGetAccountsAccountIdOverdraftLimits",
        summary = "Obtém os limites da conta identificada por accountId.",
        description = "Método para obter os limites da conta de depósito à vista, poupança ou pagamento pré-paga identificada por accountId mantida pelo cliente na instituição transmissora. Para as instituições financeiras transmissoras que possuam contas sem limites associados devem retornar HTTP Status 200 com o objeto “data” vazio, sem nenhum atributo interno."
    )
    @Tag(name = "Accounts")
    @SecurityRequirementsSet({
        @SecurityRequirement(name = "OpenId", scopes = "openid"),
        @SecurityRequirement(name = "OAuth2Security", scopes = {"consent:consentId", "accounts"})
    })
    @APIResponse(responseCode = "200", ref = "OKResponseAccountOverdraftLimits")
    @APIResponse(responseCode = "400", ref = "BadRequestMetaSingle")
    @APIResponse(responseCode = "401", ref = "UnauthorizedMetaSingle")
    @APIResponse(responseCode = "403", ref = "ForbiddenMetaSingle")
    @APIResponse(responseCode = "404", ref = "NotFoundMetaSingle")
    @APIResponse(responseCode = "405", ref = "MethodNotAllowedMetaSingle")
    @APIResponse(responseCode = "406", ref = "NotAcceptableMetaSingle")
    @APIResponse(responseCode = "422", ref = "UnprocessableEntityMetaSingle")
    @APIResponse(responseCode = "423", ref = "LockedMetaSingle")
    @APIResponse(responseCode = "429", ref = "TooManyRequestsMetaSingle")
    @APIResponse(responseCode = "500", ref = "InternalServerErrorMetaSingle")
    @APIResponse(responseCode = "504", ref = "GatewayTimeoutMetaSingle")
    @APIResponse(responseCode = "529", ref = "SiteIsOverloadedMetaSingle")
    @APIResponse(responseCode = "default", ref = "DefaultMetaSingle")
    public RestResponse<ResponseAccountOverdraftLimitsDTO> accountsGetAccountsAccountIdOverdraftLimits(
            @Valid @BeanParam AccountsGetAccountsAccountIdOverdraftLimitsParams params,
            @Context UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountIdOverdraftLimits(
                context,
                params.xFapiAuthDate(),
                params.xFapiCustomerIpAddress(),
                params.xFapiInteractionId(),
                params.xCustomerUserAgent(),
                params.accountId());
    }

    @GET
    @Path("/accounts/{accountId}/reserved-balances")
    @Produces(MediaType.APPLICATION_JSON)
    @Authenticated
    @Operation(
        operationId = "accountsGetAccountsAccountIdReservedBalances",
        summary = "Obtém os saldos reservados em produtos caixinhas/reserva.",
        description = """
            Método para obter os saldos reservados em produtos caixinhas/reserva.

            [RESTRIÇÃO] Está no escopo de compartilhamento da API Contas: Reservas sem rendimento, como forma se separar dinheiro para gasto futuro, e Reservas com rendimento, mas não atreladas a um investimento associado ao CPF/CNPJ do cliente.

            Nos casos em que o produto é ofertado pela transmissora mas o cliente não possui reserva de saldo, a listagem do endpoint reserved-balances deve vir vazia, com status code 200.

            Para instituições que não possuam o produto reserva de saldo, deve ser retornado o HTTP Status Code 404 – Not Found, seguindo os padrões de response para as APIs do ecossistema.
            """
    )
    @Tag(name = "Accounts")
    @SecurityRequirementsSet({
        @SecurityRequirement(name = "OpenId", scopes = "openid"),
        @SecurityRequirement(name = "OAuth2Security", scopes = {"consent:consentId", "accounts"})
    })
    @APIResponse(responseCode = "200", ref = "OKResponseAccountReservedBalances")
    @APIResponse(responseCode = "400", ref = "BadRequestMetaSingle")
    @APIResponse(responseCode = "401", ref = "UnauthorizedMetaSingle")
    @APIResponse(responseCode = "403", ref = "ForbiddenMetaSingle")
    @APIResponse(responseCode = "404", ref = "NotFoundMetaSingle")
    @APIResponse(responseCode = "405", ref = "MethodNotAllowedMetaSingle")
    @APIResponse(responseCode = "406", ref = "NotAcceptableMetaSingle")
    @APIResponse(responseCode = "422", ref = "UnprocessableEntityMetaSingle")
    @APIResponse(responseCode = "423", ref = "LockedMetaSingle")
    @APIResponse(responseCode = "429", ref = "TooManyRequestsMetaSingle")
    @APIResponse(responseCode = "500", ref = "InternalServerErrorMetaSingle")
    @APIResponse(responseCode = "504", ref = "GatewayTimeoutMetaSingle")
    @APIResponse(responseCode = "529", ref = "SiteIsOverloadedMetaSingle")
    @APIResponse(responseCode = "default", ref = "DefaultMetaSingle")
    public RestResponse<ResponseReservedBalancesDTO> accountsGetAccountsAccountIdReservedBalances(
            @Valid @BeanParam AccountsGetAccountsAccountIdReservedBalancesParams params,
            @Context UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountIdReservedBalances(
                context,
                params.xFapiAuthDate(),
                params.xFapiCustomerIpAddress(),
                params.xFapiInteractionId(),
                params.xCustomerUserAgent(),
                params.accountId(),
                params.page(),
                params.pageSize());
    }
}
