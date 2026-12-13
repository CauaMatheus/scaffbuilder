// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import jakarta.validation.Valid;

/**
 * Conjunto de informações da Conta de: depósito à vista
 */
public record AccountOverdraftLimitsDataDTO(
    @Valid
    AccountOverdraftLimitsDataOverdraftContractedLimitDTO overdraftContractedLimit,

    @Valid
    AccountOverdraftLimitsDataOverdraftUsedLimitDTO overdraftUsedLimit,

    @Valid
    AccountOverdraftLimitsDataUnarrangedOverdraftAmountDTO unarrangedOverdraftAmount
) {
}
