// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record AccountDataDTO(
    @NotNull
    @Size(max = 80)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String brandName,

    @NotNull
    @Size(max = 14)
    @Pattern(regexp = "^[0-9A-Z]{12}[0-9]{2}$")
    String companyCnpj,

    @NotNull
    EnumAccountType type,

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
    @Size(min = 1, max = 100)
    @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9-]{0,99}$")
    String accountId
) {
}
