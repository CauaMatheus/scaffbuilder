// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Valor de operação contratada em caráter emergencial para cobertura de saldo devedor em conta de
 * depósitos à vista e de excesso sobre o limite pactuado de cheque especial.
 */
public record AccountOverdraftLimitsDataUnarrangedOverdraftAmountDTO(
    @NotNull
    @Size(min = 4, max = 20)
    @Pattern(regexp = "^\\d{1,15}\\.\\d{2,4}$")
    String amount,

    @NotNull
    @Size(max = 3)
    @Pattern(regexp = "^[A-Z]{3}$")
    String currency
) {
}
