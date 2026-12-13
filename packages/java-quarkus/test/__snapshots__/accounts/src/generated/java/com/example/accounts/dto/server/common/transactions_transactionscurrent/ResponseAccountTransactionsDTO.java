// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.common.transactions_transactionscurrent;

import com.example.accounts.dto.server.common.MetaOnlyRequestDateTimeDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "ResponseAccountTransactions")
public record ResponseAccountTransactionsDTO(
    @Schema(
        description = """
            Lista dos lançamentos referentes às transações realizadas e de lançamentos futuros para as contas de: depósito à vista, poupança e de pagamento pré-paga
            """
    )
    @NotNull
    @Size(min = 0)
    List<@Valid AccountTransactionsDataDTO> data,

    @NotNull
    @Valid
    TransactionsLinksDTO links,

    @NotNull
    @Valid
    MetaOnlyRequestDateTimeDTO meta
) {
}
