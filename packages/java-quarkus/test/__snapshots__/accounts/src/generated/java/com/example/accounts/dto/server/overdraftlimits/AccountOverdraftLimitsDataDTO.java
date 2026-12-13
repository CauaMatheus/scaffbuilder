// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.overdraftlimits;

import jakarta.validation.Valid;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "AccountOverdraftLimitsData",
    description = """
        Conjunto de informações da Conta de: depósito à vista
        """
)
public record AccountOverdraftLimitsDataDTO(
    @Valid
    AccountOverdraftLimitsDataOverdraftContractedLimitDTO overdraftContractedLimit,

    @Valid
    AccountOverdraftLimitsDataOverdraftUsedLimitDTO overdraftUsedLimit,

    @Valid
    AccountOverdraftLimitsDataUnarrangedOverdraftAmountDTO unarrangedOverdraftAmount
) {
}
