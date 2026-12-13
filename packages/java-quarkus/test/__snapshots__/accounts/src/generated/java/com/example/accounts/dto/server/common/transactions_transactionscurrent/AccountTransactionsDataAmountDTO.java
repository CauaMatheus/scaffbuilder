// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.common.transactions_transactionscurrent;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "AccountTransactionsDataAmount",
    description = "Valor da transação. Expresso em valor monetário com no mínimo 2 casas e no máximo 4 casas decimais."
)
public record AccountTransactionsDataAmountDTO(
    @Schema(description = "Valor relacionado ao objeto.", format = "double", example = "1000.0400")
    @NotNull
    @Size(min = 4, max = 20)
    @Pattern(regexp = "^\\d{1,15}\\.\\d{2,4}$")
    String amount,

    @Schema(description = "Moeda referente ao valor monetário, seguindo o modelo ISO-4217.", example = "BRL")
    @NotNull
    @Size(max = 3)
    @Pattern(regexp = "^[A-Z]{3}$")
    String currency
) {
}
