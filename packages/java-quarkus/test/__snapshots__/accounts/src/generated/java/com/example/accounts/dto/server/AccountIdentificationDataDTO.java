// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Conjunto dos atributos que caracterizam as Contas de: depósito à vista, poupança e de pagamento
 * pré-paga
 */
public record AccountIdentificationDataDTO(
    @NotNull
    @Size(max = 3)
    @Pattern(regexp = "^\\d{3}$")
    String compeCode,

    @Size(max = 4)
    @Pattern(regexp = "^\\d{4}$")
    String branchCode,

    @NotNull
    @Size(max = 20)
    @Pattern(regexp = "^\\d{8,20}$")
    String number,

    @Size(max = 1)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String checkDigit,

    @NotNull
    EnumAccountType type,

    @NotNull
    EnumAccountSubType subtype,

    @NotNull
    @Size(max = 3)
    @Pattern(regexp = "^(\\w{3}){1}$")
    String currency
) {
}
