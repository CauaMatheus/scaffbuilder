// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Saldo bloqueado, não disponível para utilização imediata, por motivo de bloqueio apresentado
 * para o cliente nos canais eletrônicos. Expresso em valor monetário com no mínimo 2 casas e no
 * máximo 4 casas decimais.
 */
public record AccountBalancesDataBlockedAmountDTO(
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
