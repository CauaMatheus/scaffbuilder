// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.dto.server.accounts;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(name = "AccountData")
public record AccountDataDTO(
    @Schema(
        description = "Nome da Marca reportada pelo participante no Open Finance. Recomenda-se utilizar, sempre que possível, o mesmo nome de marca atribuído no campo do diretório Customer Friendly Server Name (Authorisation Server).",
        pattern = "[\\w\\W\\s]*",
        example = "Organização A"
    )
    @NotNull
    @Size(max = 80)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String brandName,

    @Schema(
        description = "Registro completo do CNPJ da instituição responsável pelo Cadastro - o CNPJ corresponde a representação alfanumérica da inscrição no Cadastro de Pessoa Jurídica. Deve-se ter apenas os caracteres do CNPJ, sem máscara.",
        example = "21128159000166"
    )
    @NotNull
    @Size(max = 14)
    @Pattern(regexp = "^[0-9A-Z]{12}[0-9]{2}$")
    String companyCnpj,

    @NotNull
    EnumAccountType type,

    @Schema(
        description = "Código identificador atribuído pelo Banco Central do Brasil às instituições participantes do STR (Sistema de Transferência de reservas).O Compe (Sistema de Compensação de Cheques e Outros Papéis) é um sistema que identifica e processa as compensações bancárias. Ele é representado por um código de três dígitos que serve como identificador de bancos, sendo assim, cada instituição bancária possui um número exclusivo",
        example = "001"
    )
    @NotNull
    @Size(max = 3)
    @Pattern(regexp = "^\\d{3}$")
    String compeCode,

    @Schema(
        description = """
            Código da Agência detentora da conta. (Agência é a dependência destinada ao atendimento aos clientes, ao público em geral e aos associados de cooperativas de crédito, no exercício de atividades da instituição, não podendo ser móvel ou transitória)

            [Restrição] Obrigatoriamente deve ser preenchido quando o campo "type" for diferente de CONTA_PAGAMENTO_PRE_PAGA.
            """,
        example = "6272"
    )
    @Size(max = 4)
    @Pattern(regexp = "^\\d{4}$")
    String branchCode,

    @Schema(description = "Número da conta", example = "94088392")
    @NotNull
    @Size(max = 20)
    @Pattern(regexp = "^\\d{8,20}$")
    String number,

    @Schema(
        description = """
            Dígito da conta

            [Restrição] Obrigatoriamente deve ser preenchido quando o campo `type` for diferente de conta pré-paga. Nos casos em que a conta pré-paga possua dígito, o envio é obrigatório.
            """,
        pattern = "[\\w\\W\\s]*",
        example = "4"
    )
    @Size(max = 1)
    @Pattern(regexp = "(?s).*(?:[\\w\\W\\s]*).*")
    String checkDigit,

    @Schema(
        description = "Identifica de forma única  a conta do cliente, mantendo as regras de imutabilidade dentro da instituição transmissora.",
        example = "92792126019929279212650822221989319252576"
    )
    @NotNull
    @Size(min = 1, max = 100)
    @Pattern(regexp = "^[a-zA-Z0-9][a-zA-Z0-9-]{0,99}$")
    String accountId
) {
}
