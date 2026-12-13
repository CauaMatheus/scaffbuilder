// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.overdraftlimits;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "AccountOverdraftLimitsDataUnarrangedOverdraftAmount",
    description = "Valor de operação contratada em caráter emergencial para cobertura de saldo devedor em conta de depósitos à vista e de excesso sobre o limite pactuado de cheque especial."
)
public record AccountOverdraftLimitsDataUnarrangedOverdraftAmountDTO(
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
