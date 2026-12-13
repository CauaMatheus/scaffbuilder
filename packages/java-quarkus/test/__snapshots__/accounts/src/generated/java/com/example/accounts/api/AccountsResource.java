// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.api;

import com.example.accounts.dto.server.accounts.EnumAccountType;
import com.example.accounts.dto.server.accounts.ResponseAccountIdentificationDTO;
import com.example.accounts.dto.server.accounts.ResponseAccountListDTO;
import com.example.accounts.dto.server.balances.ResponseAccountBalancesDTO;
import com.example.accounts.dto.server.common.transactions_transactionscurrent.EnumCreditDebitIndicator;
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
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.enums.SchemaType;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;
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
            @HeaderParam("x-fapi-auth-date")
            @Parameter(
                description = "Data em que o usuário logou pela última vez com o receptor. Representada de acordo com a [RFC7231](https://tools.ietf.org/html/rfc7231).Exemplo: Sun, 10 Sep 2017 19:43:31 UTC",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$",
                    minLength = 29,
                    maxLength = 29
                )
            )
            @Size(min = 29, max = 29)
            @Pattern(regexp = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$")
            String xFapiAuthDate,

            @HeaderParam("x-fapi-customer-ip-address")
            @Parameter(
                description = "O endereço IP do usuário se estiver atualmente logado com o receptor.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "[\\w\\W\\s]*",
                    minLength = 1,
                    maxLength = 100
                )
            )
            @Size(min = 1, max = 100)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String xFapiCustomerIpAddress,

            @HeaderParam("x-fapi-interaction-id")
            @Parameter(
                description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                required = true,
                schema = @Schema(
                    type = SchemaType.STRING,
                    format = "uuid",
                    pattern = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
                    minLength = 1,
                    maxLength = 36,
                    example = "d78fc4e5-37ca-4da3-adf2-9b082bf92280"
                )
            )
            @NotNull
            @Size(min = 1, max = 36)
            UUID xFapiInteractionId,

            @HeaderParam("x-customer-user-agent")
            @Parameter(
                description = "Indica o user-agent que o usuário utiliza.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "[\\w\\W\\s]*",
                    minLength = 1,
                    maxLength = 100
                )
            )
            @Size(min = 1, max = 100)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String xCustomerUserAgent,

            @QueryParam("page")
            @Parameter(ref = "page")
            @Min(1L)
            @Max(2147483647L)
            Integer page,

            @QueryParam("page-size")
            @Parameter(
                description = "Quantidade total de registros por páginas.",
                schema = @Schema(
                    type = SchemaType.INTEGER,
                    format = "int32",
                    minimum = "1",
                    maximum = "1000",
                    defaultValue = "25"
                )
            )
            @Min(1L)
            @Max(1000L)
            Integer pageSize,

            @QueryParam("accountType")
            @Parameter(ref = "accountType")
            EnumAccountType accountType,

            @QueryParam("pagination-key")
            @Parameter(ref = "pagination-key")
            @Size(max = 2048)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String paginationKey,

            @Context
            UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccounts(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, page, pageSize, accountType, paginationKey);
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
            @HeaderParam("x-fapi-auth-date")
            @Parameter(
                description = "Data em que o usuário logou pela última vez com o receptor. Representada de acordo com a [RFC7231](https://tools.ietf.org/html/rfc7231).Exemplo: Sun, 10 Sep 2017 19:43:31 UTC",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$",
                    minLength = 29,
                    maxLength = 29
                )
            )
            @Size(min = 29, max = 29)
            @Pattern(regexp = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$")
            String xFapiAuthDate,

            @HeaderParam("x-fapi-customer-ip-address")
            @Parameter(
                description = "O endereço IP do usuário se estiver atualmente logado com o receptor.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "[\\w\\W\\s]*",
                    minLength = 1,
                    maxLength = 100
                )
            )
            @Size(min = 1, max = 100)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String xFapiCustomerIpAddress,

            @HeaderParam("x-fapi-interaction-id")
            @Parameter(
                description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                required = true,
                schema = @Schema(
                    type = SchemaType.STRING,
                    format = "uuid",
                    pattern = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
                    minLength = 1,
                    maxLength = 36,
                    example = "d78fc4e5-37ca-4da3-adf2-9b082bf92280"
                )
            )
            @NotNull
            @Size(min = 1, max = 36)
            UUID xFapiInteractionId,

            @HeaderParam("x-customer-user-agent")
            @Parameter(
                description = "Indica o user-agent que o usuário utiliza.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "[\\w\\W\\s]*",
                    minLength = 1,
                    maxLength = 100
                )
            )
            @Size(min = 1, max = 100)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String xCustomerUserAgent,

            @PathParam("accountId")
            @Parameter(ref = "accountId")
            @NotNull
            @Size(max = 100)
            @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9\\-]{0,99}$")
            String accountId,

            @Context
            UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountId(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId);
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
            @HeaderParam("x-fapi-auth-date")
            @Parameter(
                description = "Data em que o usuário logou pela última vez com o receptor. Representada de acordo com a [RFC7231](https://tools.ietf.org/html/rfc7231).Exemplo: Sun, 10 Sep 2017 19:43:31 UTC",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$",
                    minLength = 29,
                    maxLength = 29
                )
            )
            @Size(min = 29, max = 29)
            @Pattern(regexp = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$")
            String xFapiAuthDate,

            @HeaderParam("x-fapi-customer-ip-address")
            @Parameter(
                description = "O endereço IP do usuário se estiver atualmente logado com o receptor.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "[\\w\\W\\s]*",
                    minLength = 1,
                    maxLength = 100
                )
            )
            @Size(min = 1, max = 100)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String xFapiCustomerIpAddress,

            @HeaderParam("x-fapi-interaction-id")
            @Parameter(
                description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                required = true,
                schema = @Schema(
                    type = SchemaType.STRING,
                    format = "uuid",
                    pattern = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
                    minLength = 1,
                    maxLength = 36,
                    example = "d78fc4e5-37ca-4da3-adf2-9b082bf92280"
                )
            )
            @NotNull
            @Size(min = 1, max = 36)
            UUID xFapiInteractionId,

            @HeaderParam("x-customer-user-agent")
            @Parameter(
                description = "Indica o user-agent que o usuário utiliza.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "[\\w\\W\\s]*",
                    minLength = 1,
                    maxLength = 100
                )
            )
            @Size(min = 1, max = 100)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String xCustomerUserAgent,

            @PathParam("accountId")
            @Parameter(ref = "accountId")
            @NotNull
            @Size(max = 100)
            @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9\\-]{0,99}$")
            String accountId,

            @Context
            UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountIdBalances(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId);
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
            @HeaderParam("x-fapi-auth-date")
            @Parameter(
                description = "Data em que o usuário logou pela última vez com o receptor. Representada de acordo com a [RFC7231](https://tools.ietf.org/html/rfc7231).Exemplo: Sun, 10 Sep 2017 19:43:31 UTC",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$",
                    minLength = 29,
                    maxLength = 29
                )
            )
            @Size(min = 29, max = 29)
            @Pattern(regexp = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$")
            String xFapiAuthDate,

            @HeaderParam("x-fapi-customer-ip-address")
            @Parameter(
                description = "O endereço IP do usuário se estiver atualmente logado com o receptor.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "[\\w\\W\\s]*",
                    minLength = 1,
                    maxLength = 100
                )
            )
            @Size(min = 1, max = 100)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String xFapiCustomerIpAddress,

            @HeaderParam("x-fapi-interaction-id")
            @Parameter(
                description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                required = true,
                schema = @Schema(
                    type = SchemaType.STRING,
                    format = "uuid",
                    pattern = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
                    minLength = 1,
                    maxLength = 36,
                    example = "d78fc4e5-37ca-4da3-adf2-9b082bf92280"
                )
            )
            @NotNull
            @Size(min = 1, max = 36)
            UUID xFapiInteractionId,

            @HeaderParam("x-customer-user-agent")
            @Parameter(
                description = "Indica o user-agent que o usuário utiliza.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "[\\w\\W\\s]*",
                    minLength = 1,
                    maxLength = 100
                )
            )
            @Size(min = 1, max = 100)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String xCustomerUserAgent,

            @PathParam("accountId")
            @Parameter(ref = "accountId")
            @NotNull
            @Size(max = 100)
            @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9\\-]{0,99}$")
            String accountId,

            @QueryParam("page")
            @Parameter(ref = "page")
            @Min(1L)
            @Max(2147483647L)
            Integer page,

            @QueryParam("page-size")
            @Parameter(
                description = "Quantidade total de registros por páginas.",
                schema = @Schema(
                    type = SchemaType.INTEGER,
                    format = "int32",
                    minimum = "1",
                    maximum = "1000",
                    defaultValue = "25"
                )
            )
            @Min(1L)
            @Max(1000L)
            Integer pageSize,

            @QueryParam("fromBookingDate")
            @Parameter(ref = "fromBookingDate")
            @Size(max = 10)
            LocalDate fromBookingDate,

            @QueryParam("toBookingDate")
            @Parameter(ref = "toBookingDate")
            @Size(max = 10)
            LocalDate toBookingDate,

            @QueryParam("creditDebitIndicator")
            @Parameter(ref = "creditDebitIndicator")
            EnumCreditDebitIndicator creditDebitIndicator,

            @QueryParam("pagination-key")
            @Parameter(ref = "pagination-key")
            @Size(max = 2048)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String paginationKey,

            @Context
            UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountIdTransactions(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId, page, pageSize, fromBookingDate, toBookingDate, creditDebitIndicator, paginationKey);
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
            @HeaderParam("x-fapi-auth-date")
            @Parameter(
                description = "Data em que o usuário logou pela última vez com o receptor. Representada de acordo com a [RFC7231](https://tools.ietf.org/html/rfc7231).Exemplo: Sun, 10 Sep 2017 19:43:31 UTC",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$",
                    minLength = 29,
                    maxLength = 29
                )
            )
            @Size(min = 29, max = 29)
            @Pattern(regexp = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$")
            String xFapiAuthDate,

            @HeaderParam("x-fapi-customer-ip-address")
            @Parameter(
                description = "O endereço IP do usuário se estiver atualmente logado com o receptor.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "[\\w\\W\\s]*",
                    minLength = 1,
                    maxLength = 100
                )
            )
            @Size(min = 1, max = 100)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String xFapiCustomerIpAddress,

            @HeaderParam("x-fapi-interaction-id")
            @Parameter(
                description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                required = true,
                schema = @Schema(
                    type = SchemaType.STRING,
                    format = "uuid",
                    pattern = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
                    minLength = 1,
                    maxLength = 36,
                    example = "d78fc4e5-37ca-4da3-adf2-9b082bf92280"
                )
            )
            @NotNull
            @Size(min = 1, max = 36)
            UUID xFapiInteractionId,

            @HeaderParam("x-customer-user-agent")
            @Parameter(
                description = "Indica o user-agent que o usuário utiliza.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "[\\w\\W\\s]*",
                    minLength = 1,
                    maxLength = 100
                )
            )
            @Size(min = 1, max = 100)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String xCustomerUserAgent,

            @PathParam("accountId")
            @Parameter(ref = "accountId")
            @NotNull
            @Size(max = 100)
            @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9\\-]{0,99}$")
            String accountId,

            @QueryParam("page")
            @Parameter(ref = "page")
            @Min(1L)
            @Max(2147483647L)
            Integer page,

            @QueryParam("page-size")
            @Parameter(
                description = "Quantidade total de registros por páginas.",
                schema = @Schema(
                    type = SchemaType.INTEGER,
                    format = "int32",
                    minimum = "1",
                    maximum = "1000",
                    defaultValue = "25"
                )
            )
            @Min(1L)
            @Max(1000L)
            Integer pageSize,

            @QueryParam("fromBookingDate")
            @Parameter(
                description = """
                    Data inicial de filtragem. O período máximo utilizado no filtro é de 7 dias no passado, inclusive (D-6), e 12 meses no futuro. A filtragem deve ser feita utilizando o campo `transactionDateTime`.

                    [Restrição] Deve obrigatoriamente ser enviado caso o campo toBookingDate seja informado. Caso não seja informado, deve ser assumido o dia atual.\s
                    """,
                schema = @Schema(
                    type = SchemaType.STRING,
                    format = "date",
                    maxLength = 10,
                    example = "2021-05-21"
                )
            )
            @Size(max = 10)
            LocalDate fromBookingDate,

            @QueryParam("toBookingDate")
            @Parameter(
                description = """
                    Data final de filtragem. O período máximo utilizado no filtro é de 7 dias no passado, inclusive (D-6), e 12 meses no futuro. A filtragem deve ser feita utilizando o campo `transactionDateTime`.

                    [Restrição] Deve obrigatoriamente ser enviado caso o campo fromBookingDate seja informado. Caso não seja informado, deve ser assumido o dia atual. \s
                    """,
                schema = @Schema(
                    type = SchemaType.STRING,
                    format = "date",
                    maxLength = 10,
                    example = "2021-05-21"
                )
            )
            @Size(max = 10)
            LocalDate toBookingDate,

            @QueryParam("creditDebitIndicator")
            @Parameter(ref = "creditDebitIndicator")
            EnumCreditDebitIndicator creditDebitIndicator,

            @QueryParam("pagination-key")
            @Parameter(ref = "pagination-key")
            @Size(max = 2048)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String paginationKey,

            @Context
            UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountIdTransactionsCurrent(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId, page, pageSize, fromBookingDate, toBookingDate, creditDebitIndicator, paginationKey);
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
            @HeaderParam("x-fapi-auth-date")
            @Parameter(
                description = "Data em que o usuário logou pela última vez com o receptor. Representada de acordo com a [RFC7231](https://tools.ietf.org/html/rfc7231).Exemplo: Sun, 10 Sep 2017 19:43:31 UTC",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$",
                    minLength = 29,
                    maxLength = 29
                )
            )
            @Size(min = 29, max = 29)
            @Pattern(regexp = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$")
            String xFapiAuthDate,

            @HeaderParam("x-fapi-customer-ip-address")
            @Parameter(
                description = "O endereço IP do usuário se estiver atualmente logado com o receptor.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "[\\w\\W\\s]*",
                    minLength = 1,
                    maxLength = 100
                )
            )
            @Size(min = 1, max = 100)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String xFapiCustomerIpAddress,

            @HeaderParam("x-fapi-interaction-id")
            @Parameter(
                description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                required = true,
                schema = @Schema(
                    type = SchemaType.STRING,
                    format = "uuid",
                    pattern = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
                    minLength = 1,
                    maxLength = 36,
                    example = "d78fc4e5-37ca-4da3-adf2-9b082bf92280"
                )
            )
            @NotNull
            @Size(min = 1, max = 36)
            UUID xFapiInteractionId,

            @HeaderParam("x-customer-user-agent")
            @Parameter(
                description = "Indica o user-agent que o usuário utiliza.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "[\\w\\W\\s]*",
                    minLength = 1,
                    maxLength = 100
                )
            )
            @Size(min = 1, max = 100)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String xCustomerUserAgent,

            @PathParam("accountId")
            @Parameter(ref = "accountId")
            @NotNull
            @Size(max = 100)
            @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9\\-]{0,99}$")
            String accountId,

            @Context
            UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountIdOverdraftLimits(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId);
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
            @HeaderParam("x-fapi-auth-date")
            @Parameter(
                description = "Data em que o usuário logou pela última vez com o receptor. Representada de acordo com a [RFC7231](https://tools.ietf.org/html/rfc7231).Exemplo: Sun, 10 Sep 2017 19:43:31 UTC",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$",
                    minLength = 29,
                    maxLength = 29
                )
            )
            @Size(min = 29, max = 29)
            @Pattern(regexp = "^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \\d{4} \\d{2}:\\d{2}:\\d{2} (GMT|UTC)$")
            String xFapiAuthDate,

            @HeaderParam("x-fapi-customer-ip-address")
            @Parameter(
                description = "O endereço IP do usuário se estiver atualmente logado com o receptor.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "[\\w\\W\\s]*",
                    minLength = 1,
                    maxLength = 100
                )
            )
            @Size(min = 1, max = 100)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String xFapiCustomerIpAddress,

            @HeaderParam("x-fapi-interaction-id")
            @Parameter(
                description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                required = true,
                schema = @Schema(
                    type = SchemaType.STRING,
                    format = "uuid",
                    pattern = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
                    minLength = 1,
                    maxLength = 36,
                    example = "d78fc4e5-37ca-4da3-adf2-9b082bf92280"
                )
            )
            @NotNull
            @Size(min = 1, max = 36)
            UUID xFapiInteractionId,

            @HeaderParam("x-customer-user-agent")
            @Parameter(
                description = "Indica o user-agent que o usuário utiliza.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "[\\w\\W\\s]*",
                    minLength = 1,
                    maxLength = 100
                )
            )
            @Size(min = 1, max = 100)
            @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
            String xCustomerUserAgent,

            @PathParam("accountId")
            @Parameter(ref = "accountId")
            @NotNull
            @Size(max = 100)
            @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9\\-]{0,99}$")
            String accountId,

            @QueryParam("page")
            @Parameter(ref = "page")
            @Min(1L)
            @Max(2147483647L)
            Integer page,

            @QueryParam("page-size")
            @Parameter(
                description = "Quantidade total de registros por páginas.",
                schema = @Schema(
                    type = SchemaType.INTEGER,
                    format = "int32",
                    minimum = "1",
                    maximum = "1000",
                    defaultValue = "25"
                )
            )
            @Min(1L)
            @Max(1000L)
            Integer pageSize,

            @Context
            UriInfo uriInfo) {
        scopes.require(new String[] {"openid", "consent:*", "accounts"});
        RequestContext context = requestContexts.create(uriInfo, Map.of("consentId", "consent"));
        return service.accountsGetAccountsAccountIdReservedBalances(context, xFapiAuthDate, xFapiCustomerIpAddress, xFapiInteractionId, xCustomerUserAgent, accountId, page, pageSize);
    }
}
