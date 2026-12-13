// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.reservedbalances;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "AccountReservedBalancesDataItemAvailableAmountItemRemuneration",
    description = "Remuneração aplicada a reserva"
)
public record AccountReservedBalancesDataItemAvailableAmountItemRemunerationDTO(
    @Schema(
        description = """
            Taxa de remuneração pré fixada para a reserva de saldo. p.ex. 0.014500. O preenchimento deve respeitar as 6 casas decimais, mesmo que venham preenchidas com zeros(representação de porcentagem p.ex: 0.150000. Este valor representa 15%. O valor 1 representa 100%).\s

            [Restrição] Campo de preenchimento obrigatório pelas participantes quando campo `postFixedIndexerPercentage` não for preenchido
            """,
        format = "double",
        example = "0.300000"
    )
    @Size(min = 8, max = 8)
    @Pattern(regexp = "^\\d{1}\\.\\d{6}$")
    String preFixedRate,

    @Schema(
        description = """
            Percentual do indexador pós fixado para a reserva de saldo. p.ex. 0.014500. O preenchimento deve respeitar as 6 casas decimais, mesmo que venham preenchidas com zeros(representação de porcentagem p.ex: 0.150000. Este valor representa 15%. O valor 1 representa 100%).\s

            [Restrição] Campo de preenchimento obrigatório pelas participantes quando campo `preFixedRate` não for preenchido
            """,
        format = "double",
        example = "0.300000"
    )
    @Size(min = 8, max = 8)
    @Pattern(regexp = "^\\d{1}\\.\\d{6}$")
    String postFixedIndexerPercentage,

    @Schema(description = "Tipo da taxa de remuneração (linear ou exponencial)")
    @NotNull
    AccountReservedBalancesDataItemAvailableAmountItemRemunerationRateType rateType,

    @Schema(description = "Índice utilizado como referência para remuneração da reserva")
    @NotNull
    AccountReservedBalancesDataItemAvailableAmountItemRemunerationIndexer indexer,

    @Schema(description = "Base de cálculo (dias úteis ou dias corridos)")
    @NotNull
    AccountReservedBalancesDataItemAvailableAmountItemRemunerationCalculation calculation,

    @Schema(description = "Periodicidade da taxa de remuneração (mensal, anual, diário, semestral)")
    @NotNull
    AccountReservedBalancesDataItemAvailableAmountItemRemunerationRatePeriodicity ratePeriodicity,

    @Schema(
        description = """
            Informações adicionais do indexador

            [Restrição] Campo de preenchimento obrigatório pelas participantes quando houver `Outros` no campo `indexer`
            """,
        pattern = "[\\w\\W\\s]*",
        example = "Dólar"
    )
    @Size(max = 50)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String indexerAdditionalInfo
) {
}
