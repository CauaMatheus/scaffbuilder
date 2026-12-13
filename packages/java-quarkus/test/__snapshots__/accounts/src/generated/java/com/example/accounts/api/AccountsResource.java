// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.api;

import com.example.accounts.dto.server.EnumAccountType;
import com.example.accounts.dto.server.EnumCreditDebitIndicator;
import com.example.accounts.dto.server.ResponseAccountBalancesDTO;
import com.example.accounts.dto.server.ResponseAccountIdentificationDTO;
import com.example.accounts.dto.server.ResponseAccountListDTO;
import com.example.accounts.dto.server.ResponseAccountOverdraftLimitsDTO;
import com.example.accounts.dto.server.ResponseAccountTransactionsDTO;
import com.example.accounts.dto.server.ResponseReservedBalancesDTO;
import com.example.accounts.service.AccountsService;
import com.example.accounts.shared.RequestContext;
import com.example.accounts.shared.RequestContexts;
import com.example.accounts.shared.Scopes;
import io.quarkus.security.Authenticated;
import io.smallrye.common.annotation.RunOnVirtualThread;
import jakarta.inject.Inject;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.UriInfo;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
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

    /**
     * Obtém a lista de contas consentidas pelo cliente.
     */
    @GET
    @Path("/accounts")
    @Produces(MediaType.APPLICATION_JSON)
    @Authenticated
    public RestResponse<ResponseAccountListDTO> accountsGetAccounts(
            @HeaderParam("x-fapi-auth-date") @Size(min = 29, max = 29) @Pattern(regexp = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$") String xFapiAuthDate,
            @HeaderParam("x-fapi-customer-ip-address") @Size(min = 1, max = 100) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String xFapiCustomerIpAddress,
            @HeaderParam("x-fapi-interaction-id") @NotNull @Size(min = 1, max = 36) UUID xFapiInteractionId,
            @HeaderParam("x-customer-user-agent") @Size(min = 1, max = 100) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String xCustomerUserAgent,
            @QueryParam("page") @Min(1L) @Max(2147483647L) Integer page,
            @QueryParam("page-size") @Min(1L) @Max(1000L) Integer pageSize,
            @QueryParam("accountType") EnumAccountType accountType,
            @QueryParam("pagination-key") @Size(max = 2048) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String paginationKey,
            @Context UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccounts(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, page, pageSize, accountType, paginationKey);
    }

    /**
     * Obtém os dados de identificação da conta identificada por accountId.
     */
    @GET
    @Path("/accounts/{accountId}")
    @Produces(MediaType.APPLICATION_JSON)
    @Authenticated
    public RestResponse<ResponseAccountIdentificationDTO> accountsGetAccountsAccountId(
            @HeaderParam("x-fapi-auth-date") @Size(min = 29, max = 29) @Pattern(regexp = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$") String xFapiAuthDate,
            @HeaderParam("x-fapi-customer-ip-address") @Size(min = 1, max = 100) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String xFapiCustomerIpAddress,
            @HeaderParam("x-fapi-interaction-id") @NotNull @Size(min = 1, max = 36) UUID xFapiInteractionId,
            @HeaderParam("x-customer-user-agent") @Size(min = 1, max = 100) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String xCustomerUserAgent,
            @PathParam("accountId") @NotNull @Size(max = 100) @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9\\-]{0,99}$") String accountId,
            @Context UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountId(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId);
    }

    /**
     * Obtém os saldos da conta identificada por accountId.
     */
    @GET
    @Path("/accounts/{accountId}/balances")
    @Produces(MediaType.APPLICATION_JSON)
    @Authenticated
    public RestResponse<ResponseAccountBalancesDTO> accountsGetAccountsAccountIdBalances(
            @HeaderParam("x-fapi-auth-date") @Size(min = 29, max = 29) @Pattern(regexp = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$") String xFapiAuthDate,
            @HeaderParam("x-fapi-customer-ip-address") @Size(min = 1, max = 100) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String xFapiCustomerIpAddress,
            @HeaderParam("x-fapi-interaction-id") @NotNull @Size(min = 1, max = 36) UUID xFapiInteractionId,
            @HeaderParam("x-customer-user-agent") @Size(min = 1, max = 100) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String xCustomerUserAgent,
            @PathParam("accountId") @NotNull @Size(max = 100) @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9\\-]{0,99}$") String accountId,
            @Context UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountIdBalances(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId);
    }

    /**
     * Obtém a lista de transações da conta identificada por accountId.
     */
    @GET
    @Path("/accounts/{accountId}/transactions")
    @Produces(MediaType.APPLICATION_JSON)
    @Authenticated
    public RestResponse<ResponseAccountTransactionsDTO> accountsGetAccountsAccountIdTransactions(
            @HeaderParam("x-fapi-auth-date") @Size(min = 29, max = 29) @Pattern(regexp = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$") String xFapiAuthDate,
            @HeaderParam("x-fapi-customer-ip-address") @Size(min = 1, max = 100) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String xFapiCustomerIpAddress,
            @HeaderParam("x-fapi-interaction-id") @NotNull @Size(min = 1, max = 36) UUID xFapiInteractionId,
            @HeaderParam("x-customer-user-agent") @Size(min = 1, max = 100) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String xCustomerUserAgent,
            @PathParam("accountId") @NotNull @Size(max = 100) @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9\\-]{0,99}$") String accountId,
            @QueryParam("page") @Min(1L) @Max(2147483647L) Integer page,
            @QueryParam("page-size") @Min(1L) @Max(1000L) Integer pageSize,
            @QueryParam("fromBookingDate") @Size(max = 10) LocalDate fromBookingDate,
            @QueryParam("toBookingDate") @Size(max = 10) LocalDate toBookingDate,
            @QueryParam("creditDebitIndicator") EnumCreditDebitIndicator creditDebitIndicator,
            @QueryParam("pagination-key") @Size(max = 2048) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String paginationKey,
            @Context UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountIdTransactions(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId, page, pageSize, fromBookingDate, toBookingDate, creditDebitIndicator, paginationKey);
    }

    /**
     * Obtém a lista de transações recentes (últimos 7 dias) da conta identificada por accountId.
     */
    @GET
    @Path("/accounts/{accountId}/transactions-current")
    @Produces(MediaType.APPLICATION_JSON)
    @Authenticated
    public RestResponse<ResponseAccountTransactionsDTO> accountsGetAccountsAccountIdTransactionsCurrent(
            @HeaderParam("x-fapi-auth-date") @Size(min = 29, max = 29) @Pattern(regexp = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$") String xFapiAuthDate,
            @HeaderParam("x-fapi-customer-ip-address") @Size(min = 1, max = 100) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String xFapiCustomerIpAddress,
            @HeaderParam("x-fapi-interaction-id") @NotNull @Size(min = 1, max = 36) UUID xFapiInteractionId,
            @HeaderParam("x-customer-user-agent") @Size(min = 1, max = 100) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String xCustomerUserAgent,
            @PathParam("accountId") @NotNull @Size(max = 100) @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9\\-]{0,99}$") String accountId,
            @QueryParam("page") @Min(1L) @Max(2147483647L) Integer page,
            @QueryParam("page-size") @Min(1L) @Max(1000L) Integer pageSize,
            @QueryParam("fromBookingDate") @Size(max = 10) LocalDate fromBookingDate,
            @QueryParam("toBookingDate") @Size(max = 10) LocalDate toBookingDate,
            @QueryParam("creditDebitIndicator") EnumCreditDebitIndicator creditDebitIndicator,
            @QueryParam("pagination-key") @Size(max = 2048) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String paginationKey,
            @Context UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountIdTransactionsCurrent(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId, page, pageSize, fromBookingDate, toBookingDate, creditDebitIndicator, paginationKey);
    }

    /**
     * Obtém os limites da conta identificada por accountId.
     */
    @GET
    @Path("/accounts/{accountId}/overdraft-limits")
    @Produces(MediaType.APPLICATION_JSON)
    @Authenticated
    public RestResponse<ResponseAccountOverdraftLimitsDTO> accountsGetAccountsAccountIdOverdraftLimits(
            @HeaderParam("x-fapi-auth-date") @Size(min = 29, max = 29) @Pattern(regexp = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$") String xFapiAuthDate,
            @HeaderParam("x-fapi-customer-ip-address") @Size(min = 1, max = 100) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String xFapiCustomerIpAddress,
            @HeaderParam("x-fapi-interaction-id") @NotNull @Size(min = 1, max = 36) UUID xFapiInteractionId,
            @HeaderParam("x-customer-user-agent") @Size(min = 1, max = 100) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String xCustomerUserAgent,
            @PathParam("accountId") @NotNull @Size(max = 100) @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9\\-]{0,99}$") String accountId,
            @Context UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountIdOverdraftLimits(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId);
    }

    /**
     * Obtém os saldos reservados em produtos caixinhas/reserva.
     */
    @GET
    @Path("/accounts/{accountId}/reserved-balances")
    @Produces(MediaType.APPLICATION_JSON)
    @Authenticated
    public RestResponse<ResponseReservedBalancesDTO> accountsGetAccountsAccountIdReservedBalances(
            @HeaderParam("x-fapi-auth-date") @Size(min = 29, max = 29) @Pattern(regexp = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$") String xFapiAuthDate,
            @HeaderParam("x-fapi-customer-ip-address") @Size(min = 1, max = 100) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String xFapiCustomerIpAddress,
            @HeaderParam("x-fapi-interaction-id") @NotNull @Size(min = 1, max = 36) UUID xFapiInteractionId,
            @HeaderParam("x-customer-user-agent") @Size(min = 1, max = 100) @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*") String xCustomerUserAgent,
            @PathParam("accountId") @NotNull @Size(max = 100) @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9\\-]{0,99}$") String accountId,
            @QueryParam("page") @Min(1L) @Max(2147483647L) Integer page,
            @QueryParam("page-size") @Min(1L) @Max(1000L) Integer pageSize,
            @Context UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountIdReservedBalances(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId, page, pageSize);
    }
}
