// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.api.params;

import com.example.accounts.dto.server.common.transactions_transactionscurrent.EnumCreditDebitIndicator;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.QueryParam;
import java.time.LocalDate;
import java.util.UUID;
import org.eclipse.microprofile.openapi.annotations.enums.SchemaType;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;

/**
 * Parâmetros de path, query e header de accountsGetAccountsAccountIdTransactionsCurrent, lidos pelo Quarkus (@BeanParam)
 * e validados antes de chegar ao AccountsService (D36).
 */
public record AccountsGetAccountsAccountIdTransactionsCurrentParams(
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
        schema = @Schema(type = SchemaType.STRING, pattern = "[\\w\\W\\s]*", minLength = 1, maxLength = 100)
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
        schema = @Schema(type = SchemaType.STRING, pattern = "[\\w\\W\\s]*", minLength = 1, maxLength = 100)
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
        schema = @Schema(type = SchemaType.STRING, format = "date", maxLength = 10, example = "2021-05-21")
    )
    @Size(max = 10)
    LocalDate fromBookingDate,

    @QueryParam("toBookingDate")
    @Parameter(
        description = """
            Data final de filtragem. O período máximo utilizado no filtro é de 7 dias no passado, inclusive (D-6), e 12 meses no futuro. A filtragem deve ser feita utilizando o campo `transactionDateTime`.

            [Restrição] Deve obrigatoriamente ser enviado caso o campo fromBookingDate seja informado. Caso não seja informado, deve ser assumido o dia atual. \s
            """,
        schema = @Schema(type = SchemaType.STRING, format = "date", maxLength = 10, example = "2021-05-21")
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
    String paginationKey
) {
}
