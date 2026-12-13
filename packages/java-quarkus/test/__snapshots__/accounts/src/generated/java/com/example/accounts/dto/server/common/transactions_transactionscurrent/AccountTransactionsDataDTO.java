// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.common.transactions_transactionscurrent;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "AccountTransactionsData")
public record AccountTransactionsDataDTO(
    @Schema(
        description = """
            Código ou identificador único prestado pela instituição que mantém a conta para representar a transação individual.\s
            O ideal é que o `transactionId` seja imutável.\s
            No entanto, o `transactionId` deve obedecer, no mínimo, as regras de imutabilidade propostas conforme tabela “Data de imutabilidade por tipo de transação” presente nas orientações desta API.
            """,
        example = "TXpRMU9UQTROMWhZV2xSU1FUazJSMDl"
    )
    @NotNull
    @Size(min = 1, max = 100)
    @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9-]{0,99}$")
    String transactionId,

    @NotNull
    EnumCompletedAuthorisedPaymentIndicator completedAuthorisedPaymentType,

    @NotNull
    EnumCreditDebitIndicator creditDebitType,

    @Schema(
        description = """
            Literal usada na instituição financeira para identificar a transação.\s
            A informação apresentada precisa ser a mesma utilizada nos canais digitais da instituição (assim como o histórico de transações apresentado na tela do aplicativo ou do navegador).\s
            Caso a instituição possua mais de um canal digital, a informação compartilhada deve ser a do canal que apresenta a descrição mais completa possível da transação.\s
            Em casos onde a descrição da transação é apresentada com múltiplas linhas, todas as linhas devem ser enviadas (concatenadas) neste atributo, não sendo obrigatória a concatenação das informações já enviadas em outros atributos (ex: valor, data) do mesmo endpoint.\s
            Adicionalmente, o Banco Central pode determinar o formato de compartilhamento a ser adotado por uma instituição participante específica.
            """,
        pattern = "[\\w\\W\\s]*",
        example = "Transferencia Enviada Lima Santos"
    )
    @NotNull
    @Size(max = 200)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String transactionName,

    @NotNull
    EnumTransactionTypes type,

    @Schema(
        description = """
            Informações complementares para tipo de transação.\s

            [Restrição] Este campo é de envio obrigatório caso o campo `type` seja definido como `OUTROS`.
            """,
        pattern = "[\\w\\W\\s]*",
        example = "APLIC_FINANCEIRA"
    )
    @Size(max = 144)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String typeAdditionalInfo,

    @NotNull
    @Valid
    AccountTransactionsDataAmountDTO transactionAmount,

    @Schema(
        description = """
            Data e hora original da transação que é informada nos canais digitais. Para lançamentos Futuros a data informada deve ser a data prevista de efetivação informada nos canais digitais. Caso a instituição não saiba o horário certo da efetivação, os valores hora, minuto, segundo e milissegundo, podem ser preenchidos com zero. Após a efetivação da transação, o campo deve ser preenchido com a data e a hora da efetivação da transação.
            """,
        pattern = "(^(\\d{4})-(1[0-2]|0?[1-9])-(3[01]|[12][0-9]|0?[1-9])T(?:[01]\\d|2[0123]):(?:[012345]\\d):(?:[012345]\\d)\\.(?:[0-9]){3}Z$)",
        example = "2016-01-29T12:29:03.374Z"
    )
    @NotNull
    @Size(max = 24)
    @Pattern(regexp = "(?s).*(?:(^(\\d{4})-(1[0-2]|0?[1-9])-(3[01]|[12][0-9]|0?[1-9])T(?:[01]\\d|2[0123]):(?:[012345]\\d):(?:[012345]\\d)\\.(?:[0-9]){3}Z$)).*")
    String transactionDateTime,

    @Schema(
        description = """
            Identificação da pessoa envolvida na transação: pagador ou recebedor (Preencher com o CPF ou CNPJ, sem formatação). Com a IN BCB nº 371, a partir de 02/05/23, o envio das informações de identificação de contraparte tornou-se obrigatória para transações de pagamento. Para maiores detalhes, favor consultar a página `Orientações - Contas`.

            [Restrição] Quando o "type“ for preenchido com valor FOLHA_PAGAMENTO e a transmissora for a responsável pelo pagamento de salário (banco-folha), o partieCnpjCpf informado deve ser do empregador relacionado.
            """,
        example = "43908445778"
    )
    @Size(max = 14)
    @Pattern(regexp = "^([0-9]{11}|[0-9A-Z]{12}[0-9]{2})$")
    String partieCnpjCpf,

    EnumPartiePersonType partiePersonType,

    @Schema(
        description = """
            Código identificador atribuído pelo Banco Central do Brasil às instituições participantes do STR (Sistema de Transferência de reservas) referente à pessoa envolvida na transação. O número-código substituiu o antigo código COMPE. Todos os participantes do STR, exceto as Infraestruturas do Mercado Financeiro (IMF) e a Secretaria do Tesouro Nacional, possuem um número-código independentemente de participarem da Centralizadora da Compensação de Cheques (Compe).\s

            [RESTRIÇÃO] É de preenchimento obrigatório quando a instituição possuir o número-código.
            """,
        example = "001"
    )
    @Size(max = 3)
    @Pattern(regexp = "^\\d{3}$")
    String partieCompeCode,

    @Schema(
        description = "Código da Agência detentora da conta da pessoa envolvida na transação. (Agência é a dependência destinada ao atendimento aos clientes, ao público em geral e aos associados de cooperativas de crédito, no exercício de atividades da instituição, não podendo ser móvel ou transitória)",
        example = "6272"
    )
    @Size(max = 4)
    @Pattern(regexp = "^\\d{4}$")
    String partieBranchCode,

    @Schema(description = "Número da conta da pessoa envolvida na transação", example = "67890854360")
    @Size(max = 20)
    @Pattern(regexp = "^\\d{8,20}$")
    String partieNumber,

    @Schema(
        description = "Dígito da conta da pessoa envolvida na transação",
        pattern = "[\\w\\W\\s]*",
        example = "4"
    )
    @Size(max = 1)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String partieCheckDigit,

    @Schema(
        description = """
            Código único atribuído pelo Banco Central do Brasil a cada instituição participante do Sistema de Pagamentos.\s

            Este campo identifica o ISPB da instituição contraparte da transação e deve ser preenchido de acordo com o atributo que indica o sentido financeiro da transação, de acordo com o campo `creditDebitType`:
             - Para transações de `CREDITO` (entrada de recursos na conta): informar o ISPB da instituição de origem dos recursos.
             - Para transações de `DEBITO` (saída de recursos na conta): informar o ISPB da instituição de destino dos recursos. [RESTRIÇÃO] É de preenchimento   obrigatório quando existir informação de contraparte. \s
            """,
        example = "00300300"
    )
    @Pattern(regexp = "^[0-9A-Z]{8}$")
    String codeISPB
) {
}
