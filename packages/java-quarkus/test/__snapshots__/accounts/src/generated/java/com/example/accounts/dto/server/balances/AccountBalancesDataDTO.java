// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.balances;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "AccountBalancesData",
    description = """
        Conjunto de informações das Contas de: depósito à vista, poupança e de pagamento pré-paga
        """
)
public record AccountBalancesDataDTO(
    @NotNull
    @Valid
    AccountBalancesDataAvailableAmountDTO availableAmount,

    @NotNull
    @Valid
    AccountBalancesDataBlockedAmountDTO blockedAmount,

    @NotNull
    @Valid
    AccountBalancesDataAutomaticallyInvestedAmountDTO automaticallyInvestedAmount,

    @Schema(
        description = """
            Data e hora da última atualização do saldo. É esperado que a instituição informe a última vez que capturou o saldo para compartilhamento no Open Finance. Dessa forma, é possível que:
            - Caso a instituição capture dados de forma síncrona essa informação seja de poucos momentos;
            - Caso a instituição capture dados de forma assíncrona essa informação seja de horas ou dias no passado;
            - Quando não existente uma data vinculada especificamente ao bloco, se assume a data e hora de atualização do cadastro como um todo.

            De toda forma, é preciso continuar respeitando o prazo máximo de tempestividade da API de Contas.
            """,
        implementation = String.class,
        format = "date-time",
        pattern = "^(\\d{4})-(1[0-2]|0?[1-9])-(3[01]|[12][0-9]|0?[1-9])T(?:[01]\\d|2[0123]):(?:[012345]\\d):(?:[012345]\\d)Z$",
        example = "2021-05-21T08:30:00Z"
    )
    @NotNull
    @Size(max = 20)
    LocalDateTime updateDateTime,

    @Schema(
        description = """
            Informa se o cliente possui um saldo reservado. Caso o cliente possua reservas de saldo ativas, inclusive nos casos de saldo zerado, o valor enviado deve ser `TRUE`.
            Caso o cliente não possua o produto, deve ser `FALSE`. Se o campo retornar `TRUE`, os dados do saldo reservado se encontram no endpoint `GET /accounts/{accountId}/reserved-balances`

            [Restrição] Campo de envio obrigatório pela transmissora que oferta produtos de reservas de saldo atrelados à conta.\s
            Este campo refere-se exclusivamente a saldos de reserva que não estão associados a investimentos.\s
            Produtos de investimentos devem ser reportados nas APIs de Investimentos.
            """,
        example = "true"
    )
    Boolean hasReservedBalance
) {
}
