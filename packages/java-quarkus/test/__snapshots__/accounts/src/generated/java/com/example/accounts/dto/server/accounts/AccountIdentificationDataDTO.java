// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.accounts;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "AccountIdentificationData",
    description = """
        Conjunto dos atributos que caracterizam as Contas de: depósito à vista, poupança e de pagamento pré-paga
        """
)
public record AccountIdentificationDataDTO(
    @Schema(
        description = "Código identificador atribuído pelo Banco Central do Brasil às instituições participantes do STR (Sistema de Transferência de reservas). O número-código substituiu o antigo código COMPE. Todos os participantes do STR, exceto as Infraestruturas do Mercado Financeiro (IMF) e a Secretaria do Tesouro Nacional, possuem um número-código independentemente de participarem da Centralizadora da Compensação de Cheques (Compe).",
        example = "001"
    )
    @NotNull
    @Size(max = 3)
    @Pattern(regexp = "^\\d{3}$")
    String compeCode,

    @Schema(
        description = """
            Código da Agência detentora da conta. (Agência é a dependência destinada ao atendimento aos clientes, ao público em geral e aos associados de cooperativas de crédito, no exercício de atividades da instituição, não podendo ser móvel ou transitória)

            [Restrição] Obrigatoriamente deve ser preenchido quando o campo "type" for diferente de conta pré-paga.
            """,
        example = "6272"
    )
    @Size(max = 4)
    @Pattern(regexp = "^\\d{4}$")
    String branchCode,

    @Schema(
        description = """
            Número da conta
            """,
        example = "24550245"
    )
    @NotNull
    @Size(max = 20)
    @Pattern(regexp = "^\\d{8,20}$")
    String number,

    @Schema(
        description = """
            Dígito da conta.\s

            [Restrição] Obrigatoriamente deve ser preenchido quando o campo "type" for diferente de conta pré-paga. Nos casos em que a conta pré-paga possua dígito, o envio é obrigatório
            """,
        pattern = "[\\w\\W\\s]*",
        example = "4"
    )
    @Size(max = 1)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String checkDigit,

    @NotNull
    EnumAccountType type,

    @NotNull
    EnumAccountSubType subtype,

    @Schema(
        description = """
            Moeda referente ao valor da transação, segundo modelo ISO-4217. p.ex. 'BRL'\s
            Todos os saldos informados estão representados com a moeda vigente do Brasil
            """,
        example = "BRL"
    )
    @NotNull
    @Size(max = 3)
    @Pattern(regexp = "^(\\w{3}){1}$")
    String currency
) {
}
