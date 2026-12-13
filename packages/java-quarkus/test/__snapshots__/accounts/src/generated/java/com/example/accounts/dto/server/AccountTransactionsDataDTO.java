// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record AccountTransactionsDataDTO(
    @NotNull
    @Size(min = 1, max = 100)
    @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9-]{0,99}$")
    String transactionId,

    @NotNull
    EnumCompletedAuthorisedPaymentIndicator completedAuthorisedPaymentType,

    @NotNull
    EnumCreditDebitIndicator creditDebitType,

    @NotNull
    @Size(max = 200)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String transactionName,

    @NotNull
    EnumTransactionTypes type,

    @Size(max = 144)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String typeAdditionalInfo,

    @NotNull
    @Valid
    AccountTransactionsDataAmountDTO transactionAmount,

    @NotNull
    @Size(max = 24)
    @Pattern(regexp = "(?s).*(?:(^(\\d{4})-(1[0-2]|0?[1-9])-(3[01]|[12][0-9]|0?[1-9])T(?:[01]\\d|2[0123]):(?:[012345]\\d):(?:[012345]\\d)\\.(?:[0-9]){3}Z$)).*")
    String transactionDateTime,

    @Size(max = 14)
    @Pattern(regexp = "^([0-9]{11}|[0-9A-Z]{12}[0-9]{2})$")
    String partieCnpjCpf,

    EnumPartiePersonType partiePersonType,

    @Size(max = 3)
    @Pattern(regexp = "^\\d{3}$")
    String partieCompeCode,

    @Size(max = 4)
    @Pattern(regexp = "^\\d{4}$")
    String partieBranchCode,

    @Size(max = 20)
    @Pattern(regexp = "^\\d{8,20}$")
    String partieNumber,

    @Size(max = 1)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String partieCheckDigit,

    @Pattern(regexp = "^[0-9A-Z]{8}$")
    String codeISPB
) {
}
