// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
@OpenAPIDefinition(
    info = @Info(
        title = "API Accounts - Open Finance Brasil",
        version = "2.5.1",
        description = """
            API de contas de depósito à vista, contas de poupança e contas pré-pagas do Open Finance Brasil – Fase 2.
            API que retorna informações de contas de depósito à vista, contas de poupança e contas de pagamento pré-pagas mantidas nas instituições transmissoras por seus clientes,
            incluindo dados de identificação da conta, saldos, limites e transações.\\
            Não possui segregação entre pessoa natural e pessoa jurídica.\\
            Requer consentimento do cliente para todos os `endpoints`.

            # Orientações
            A `Role`  do diretório de participantes relacionada à presente API é a `DADOS`.\\
            Para todos os `endpoints` desta API é previsto o envio de um `token` através do header `Authorization`.\\
            Este token deverá estar relacionado ao consentimento (`consentId`) mantido na instituição transmissora dos dados, o qual permitirá a pesquisa e retorno, na API em questão, dos\s
            dados relacionados ao `consentId` específico relacionado.\\
            Os dados serão devolvidos na consulta desde que o `consentId` relacionado corresponda a um consentimento válido e com o status `AUTHORISED`.\\
            É também necessário que o recurso em questão (conta, contrato, etc) esteja disponível na instituição transmissora (ou seja, sem boqueios de qualquer natureza e com todas as autorizações/consentimentos já autorizados).\\
            Além disso as `permissions` necessárias deverão ter sido solicitadas quando da criação do consentimento relacionado (`consentId`).\\
            Relacionamos a seguir as `permissions` necessárias para a consulta de dados em cada `endpoint` da presente API.

            ## Permissions necessárias para a API Accounts

            Para cada um dos paths desta API, além dos escopos (`scopes`) indicados existem `permissions` que deverão ser observadas:

            ### `/accounts`
              - permissions:
                - GET: **ACCOUNTS_READ**
            ### `/accounts/{accountId}`
              - permissions:
                - GET: **ACCOUNTS_READ**
            ### `/accounts/{accountId}/balances`
              - permissions:
                - GET: **ACCOUNTS_BALANCES_READ**
            ### `/accounts/{accountId}/transactions`
              - permissions:
                - GET: **ACCOUNTS_TRANSACTIONS_READ**
            ### `/accounts/{accountId}/transactions-current`
              - permissions:
                - GET: **ACCOUNTS_TRANSACTIONS_READ**
            ### `/accounts/{accountId}/overdraft-limits`
              - permissions:
                - GET: **ACCOUNTS_OVERDRAFT_LIMITS_READ**
            ### `/accounts/{accountId}/reserved-balances`
              - permissions:
                - GET: **ACCOUNTS_BALANCES_READ**

            ## Data de imutabilidade por tipo de transação​
            O identificador de transações de contas é de envio obrigatório no Open Finance Brasil. De acordo com o tipo da transação deve haver o envio de um identificador único, estável e imutável em D0 ou D+1, conforme tabela abaixo
            ```
            |---------------------------------------|-------------------------|-----------------------|
            | Tipo de Transação                     | Data da Obrigatoriedade | Data da Imutabilidade |
            |---------------------------------------|-------------------------|-----------------------|
            | TED                                   | DO                      | DO                    |
            |---------------------------------------|-------------------------|-----------------------|
            | PIX                                   | DO                      | DO                    |
            |---------------------------------------|-------------------------|-----------------------|
            | TRANSFERENCIA MESMA INSTITUIÇÃO (TEF) | DO                      | DO                    |
            |---------------------------------------|-------------------------|-----------------------|
            | TARIFA SERVIÇOS AVULSOS               | DO                      | DO                    |
            |---------------------------------------|-------------------------|-----------------------|
            | FOLHA DE PAGAMENTO                    | DO                      | DO                    |
            |---------------------------------------|-------------------------|-----------------------|
            | DOC                                   | DO                      | D+1                   |
            |---------------------------------------|-------------------------|-----------------------|
            | BOLETO                                | DO                      | D+1                   |
            |---------------------------------------|-------------------------|-----------------------|
            | CONVÊNIO ARRECADAÇÃO                  | DO                      | D+1                   |
            |---------------------------------------|-------------------------|-----------------------|
            | PACOTE TARIFA SERVIÇOS                | DO                      | D+1                   |
            |---------------------------------------|-------------------------|-----------------------|
            | DEPÓSITO                              | DO                      | D+1                   |
            |---------------------------------------|-------------------------|-----------------------|
            | SAQUE                                 | DO                      | D+1                   |
            |---------------------------------------|-------------------------|-----------------------|
            | CARTÃO                                | DO                      | D+1                   |
            |---------------------------------------|-------------------------|-----------------------|
            | ENCARGOS JUROS CHEQUE ESPECIAL        | DO                      | D+1                   |
            |---------------------------------------|-------------------------|-----------------------|
            | RENDIMENTO APLICAÇÃO FINANCEIRA       | DO                      | D+1                   |
            |---------------------------------------|-------------------------|-----------------------|
            | PORTABILIDADE SALÁRIO                 | DO                      | D+1                   |
            |---------------------------------------|-------------------------|-----------------------|
            | RESGATE APLICAÇÃO FINANCEIRA          | DO                      | D+1                   |
            |---------------------------------------|-------------------------|-----------------------|
            | OPERAÇÃO DE CRÉDITO                   | DO                      | D+1                   |
            |---------------------------------------|-------------------------|-----------------------|
            | OUTROS                                | DO                      | D+1                   |
            |---------------------------------------|-------------------------|-----------------------|
            ```

            Para consultar as regras aplicáveis ao comportamento do transacionID de acordo com o status da transação, consultar a página [Orientações - Contas](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/193658890)
            """,
        contact = @Contact(
            name = "Governança do Open Finance Brasil – Especificações",
            url = "https://openbanking-brasil.github.io/areadesenvolvedor/",
            email = "gt-interfaces@openbankingbr.org"
        ),
        license = @License(name = "Apache 2.0", url = "https://www.apache.org/licenses/LICENSE-2.0")
    ),
    servers = {
        @Server(
            url = "https://api.banco.com.br/open-banking/accounts/v2",
            description = "Servidor de Produção"
        ),
        @Server(
            url = "https://apih.banco.com.br/open-banking/accounts/v2",
            description = "Servidor de Homologação"
        )
    },
    tags = @Tag(
        name = "Accounts",
        description = "Operações para listagem das informações da Conta do Cliente"
    ),
    components = @Components(
        securitySchemes = {
            @SecurityScheme(
                securitySchemeName = "OpenId",
                type = SecuritySchemeType.OPENIDCONNECT,
                openIdConnectUrl = "https://auth.mockbank.poc.raidiam.io/.well-known/openid-configuration"
            ),
            @SecurityScheme(
                securitySchemeName = "OAuth2Security",
                description = "Fluxo OAuth necessário para que a receptora tenha acesso aos dados na instituição transmissora. Requer o processo de redirecionamento e autenticação do usuário a que se referem os dados.",
                type = SecuritySchemeType.OAUTH2,
                flows = @OAuthFlows(
                    authorizationCode = @OAuthFlow(
                        authorizationUrl = "https://authserver.example/authorization",
                        tokenUrl = "https://authserver.example/token",
                        scopes = @OAuthScope(
                            name = "accounts",
                            description = "Escopo necessário para acesso à API Accounts. O controle dos endpoints específicos é feito via permissions."
                        )
                    )
                )
            )
        },
        parameters = {
            @Parameter(
                name = "accountId",
                in = ParameterIn.PATH,
                description = "Identificador da conta de depósito à vista, de poupança ou de pagamento pré-paga.",
                required = true,
                schema = @Schema(
                    type = SchemaType.STRING,
                    pattern = "^[a-zA-Z0-9][a-zA-Z0-9\\-]{0,99}$",
                    maxLength = 100
                )
            ),
            @Parameter(
                name = "accountType",
                in = ParameterIn.QUERY,
                description = "Tipos de contas. Modalidades tradicionais previstas pela Resolução 4.753, não contemplando contas vinculadas, conta de domiciliados no exterior, contas em moedas estrangeiras e conta correspondente moeda eletrônica. Vide Enum.",
                schema = @Schema(implementation = EnumAccountType.class)
            ),
            @Parameter(
                name = "creditDebitIndicator",
                in = ParameterIn.QUERY,
                description = "Indicador do tipo de lançamento",
                schema = @Schema(implementation = EnumCreditDebitIndicator.class)
            ),
            @Parameter(
                name = "fromBookingDate",
                in = ParameterIn.QUERY,
                description = "Data inicial de filtragem. [Restrição] Deve obrigatoriamente ser enviado caso o campo toBookingDate seja informado. Caso não seja informado, deve ser assumido o dia atual.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    format = "date",
                    maxLength = 10,
                    example = "2021-05-21"
                )
            ),
            @Parameter(
                name = "page",
                in = ParameterIn.QUERY,
                description = "Número da página que está sendo requisitada (o valor da primeira página é 1).",
                schema = @Schema(
                    type = SchemaType.INTEGER,
                    format = "int32",
                    minimum = "1",
                    maximum = "2147483647",
                    defaultValue = "1"
                )
            ),
            @Parameter(
                name = "pagination-key",
                in = ParameterIn.QUERY,
                description = "Identificador de rechamada, utilizado para evitar a contagem de chamadas ao endpoint durante a paginação.",
                schema = @Schema(type = SchemaType.STRING, pattern = "[\\w\\W\\s]*", maxLength = 2048)
            ),
            @Parameter(
                name = "toBookingDate",
                in = ParameterIn.QUERY,
                description = "Data final de filtragem. [Restrição] Deve obrigatoriamente ser enviado caso o campo fromBookingDate seja informado. Caso não seja informado, deve ser assumido o dia atual.",
                schema = @Schema(
                    type = SchemaType.STRING,
                    format = "date",
                    maxLength = 10,
                    example = "2021-05-21"
                )
            )
        },
        headers = @Header(
            name = "X-V",
            description = """
                Cabeçalho que indica a versão implementada da API pela instituição. Deve ser  preenchido de forma completa, por exemplo: x-v: 1.0.2
                """,
            required = true,
            schema = @Schema(type = SchemaType.STRING, pattern = "^\\d+\\.\\d+\\.\\d+$", example = "1.0.0")
        ),
        responses = {
            @APIResponse(
                name = "BadRequestMetaSingle",
                description = "A requisição foi malformada, omitindo atributos obrigatórios, seja no payload ou através de atributos na URL.",
                content = @Content(
                    mediaType = "application/json; charset=utf-8",
                    schema = @Schema(implementation = ResponseErrorMetaSingleDTO.class)
                )
            ),
            @APIResponse(
                name = "DefaultMetaSingle",
                description = "Erro inesperado.",
                content = @Content(
                    mediaType = "application/json; charset=utf-8",
                    schema = @Schema(implementation = ResponseErrorMetaSingleDTO.class)
                )
            ),
            @APIResponse(
                name = "ForbiddenMetaSingle",
                description = "O token tem escopo incorreto ou uma política de segurança foi violada",
                content = @Content(
                    mediaType = "application/json; charset=utf-8",
                    schema = @Schema(implementation = ResponseErrorMetaSingleDTO.class)
                )
            ),
            @APIResponse(
                name = "GatewayTimeoutMetaSingle",
                description = "GATEWAY TIMEOUT - A requisição não foi atendida dentro do tempo limite estabelecido",
                content = @Content(
                    mediaType = "application/json; charset=utf-8",
                    schema = @Schema(implementation = ResponseErrorMetaSingleDTO.class)
                )
            ),
            @APIResponse(
                name = "InternalServerErrorMetaSingle",
                description = "Ocorreu um erro no gateway da API ou no microsserviço",
                content = @Content(
                    mediaType = "application/json; charset=utf-8",
                    schema = @Schema(implementation = ResponseErrorMetaSingleDTO.class)
                )
            ),
            @APIResponse(
                name = "LockedMetaSingle",
                description = "Locked",
                content = @Content(
                    mediaType = "application/json; charset=utf-8",
                    schema = @Schema(implementation = ResponseErrorMetaSingleDTO.class)
                )
            ),
            @APIResponse(
                name = "MethodNotAllowedMetaSingle",
                description = "O consumidor tentou acessar o recurso com um método não suportado",
                content = @Content(
                    mediaType = "application/json; charset=utf-8",
                    schema = @Schema(implementation = ResponseErrorMetaSingleDTO.class)
                )
            ),
            @APIResponse(
                name = "NotAcceptableMetaSingle",
                description = "A solicitação continha um cabeçalho Accept diferente dos tipos de mídia permitidos ou um conjunto de caracteres diferente de UTF-8",
                content = @Content(
                    mediaType = "application/json; charset=utf-8",
                    schema = @Schema(implementation = ResponseErrorMetaSingleDTO.class)
                )
            ),
            @APIResponse(
                name = "NotFoundMetaSingle",
                description = "O recurso solicitado não existe ou não foi implementado",
                content = @Content(
                    mediaType = "application/json; charset=utf-8",
                    schema = @Schema(implementation = ResponseErrorMetaSingleDTO.class)
                )
            ),
            @APIResponse(
                name = "OKResponseAccountBalances",
                description = "Dados relativos aos saldos da conta identificada por accountId obtidos com sucesso.",
                headers = {
                    @Header(
                        name = "x-fapi-interaction-id",
                        description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                        required = true,
                        schema = @Schema(
                            type = SchemaType.STRING,
                            description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                            format = "uuid",
                            pattern = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
                            maxLength = 36,
                            example = "d78fc4e5-37ca-4da3-adf2-9b082bf92280"
                        )
                    ),
                    @Header(name = "x-v", ref = "X-V")
                },
                content = @Content(
                    mediaType = "application/json",
                    schema = @Schema(implementation = ResponseAccountBalancesDTO.class)
                )
            ),
            @APIResponse(
                name = "OKResponseAccountIdentification",
                description = "Dados de identificação da conta identificada por accountId obtidos com sucesso.",
                headers = {
                    @Header(
                        name = "x-fapi-interaction-id",
                        description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                        required = true,
                        schema = @Schema(
                            type = SchemaType.STRING,
                            description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                            format = "uuid",
                            pattern = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
                            maxLength = 36,
                            example = "d78fc4e5-37ca-4da3-adf2-9b082bf92280"
                        )
                    ),
                    @Header(name = "x-v", ref = "X-V")
                },
                content = @Content(
                    mediaType = "application/json",
                    schema = @Schema(implementation = ResponseAccountIdentificationDTO.class)
                )
            ),
            @APIResponse(
                name = "OKResponseAccountList",
                description = "Dados de identificação das contas obtidos com sucesso.",
                headers = {
                    @Header(
                        name = "x-fapi-interaction-id",
                        description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                        required = true,
                        schema = @Schema(
                            type = SchemaType.STRING,
                            description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                            format = "uuid",
                            pattern = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
                            maxLength = 36,
                            example = "d78fc4e5-37ca-4da3-adf2-9b082bf92280"
                        )
                    ),
                    @Header(name = "x-v", ref = "X-V")
                },
                content = @Content(
                    mediaType = "application/json",
                    schema = @Schema(implementation = ResponseAccountListDTO.class)
                )
            ),
            @APIResponse(
                name = "OKResponseAccountOverdraftLimits",
                description = "Dados de limites da conta identificada por accountId obtidos com sucesso.",
                headers = {
                    @Header(
                        name = "x-fapi-interaction-id",
                        description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                        required = true,
                        schema = @Schema(
                            type = SchemaType.STRING,
                            description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                            format = "uuid",
                            pattern = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
                            maxLength = 36,
                            example = "d78fc4e5-37ca-4da3-adf2-9b082bf92280"
                        )
                    ),
                    @Header(name = "x-v", ref = "X-V")
                },
                content = @Content(
                    mediaType = "application/json",
                    schema = @Schema(implementation = ResponseAccountOverdraftLimitsDTO.class)
                )
            ),
            @APIResponse(
                name = "OKResponseAccountReservedBalances",
                description = "Dados relativos aos saldos da conta identificada por accountId obtidos com sucesso.",
                headers = {
                    @Header(
                        name = "x-fapi-interaction-id",
                        description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                        required = true,
                        schema = @Schema(
                            type = SchemaType.STRING,
                            description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                            format = "uuid",
                            pattern = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
                            maxLength = 36,
                            example = "d78fc4e5-37ca-4da3-adf2-9b082bf92280"
                        )
                    ),
                    @Header(name = "x-v", ref = "X-V")
                },
                content = @Content(
                    mediaType = "application/json",
                    schema = @Schema(implementation = ResponseReservedBalancesDTO.class)
                )
            ),
            @APIResponse(
                name = "OKResponseAccountTransactions",
                description = "Dados da lista de transações da conta identificada por accountId obtidos com sucesso.",
                headers = {
                    @Header(
                        name = "x-fapi-interaction-id",
                        description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                        required = true,
                        schema = @Schema(
                            type = SchemaType.STRING,
                            description = "Um UUID [RFC4122](https://tools.ietf.org/html/rfc4122) usado como um ID de correlação entre request e response. Campo de geração e envio obrigatório pela receptora (client) e o seu valor deve ser “espelhado” pela transmissora (server) no cabeçalho de resposta. Caso não seja recebido ou se for recebido um valor inválido, a transmissora deve gerar um x-fapi-interaction-id e retorná-lo na resposta com o HTTP Status Code 400. A receptora deve acatar o valor recebido da transmissora.",
                            format = "uuid",
                            pattern = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
                            maxLength = 36,
                            example = "d78fc4e5-37ca-4da3-adf2-9b082bf92280"
                        )
                    ),
                    @Header(name = "x-v", ref = "X-V")
                },
                content = @Content(
                    mediaType = "application/json",
                    schema = @Schema(implementation = ResponseAccountTransactionsDTO.class)
                )
            ),
            @APIResponse(
                name = "SiteIsOverloadedMetaSingle",
                description = "O site está sobrecarregado e a operação foi recusada, pois foi atingido o limite máximo de TPS global, neste momento.",
                content = @Content(
                    mediaType = "application/json; charset=utf-8",
                    schema = @Schema(implementation = ResponseErrorMetaSingleDTO.class)
                )
            ),
            @APIResponse(
                name = "TooManyRequestsMetaSingle",
                description = "A operação foi recusada, pois muitas solicitações foram feitas dentro de um determinado período ou o limite global de requisições concorrentes foi atingido",
                content = @Content(
                    mediaType = "application/json; charset=utf-8",
                    schema = @Schema(implementation = ResponseErrorMetaSingleDTO.class)
                )
            ),
            @APIResponse(
                name = "UnauthorizedMetaSingle",
                description = "Cabeçalho de autenticação ausente/inválido ou token inválido",
                content = @Content(
                    mediaType = "application/json; charset=utf-8",
                    schema = @Schema(implementation = ResponseErrorMetaSingleDTO.class)
                )
            ),
            @APIResponse(
                name = "UnprocessableEntityMetaSingle",
                description = "A sintaxe da requisição esta correta, mas não foi possível processar as instruções presentes.",
                content = @Content(
                    mediaType = "application/json; charset=utf-8",
                    schema = @Schema(implementation = ResponseErrorMetaSingleDTO.class)
                )
            )
        }
    )
)
package com.example.accounts.shared;

import com.example.accounts.dto.server.accounts.EnumAccountType;
import com.example.accounts.dto.server.accounts.ResponseAccountIdentificationDTO;
import com.example.accounts.dto.server.accounts.ResponseAccountListDTO;
import com.example.accounts.dto.server.balances.ResponseAccountBalancesDTO;
import com.example.accounts.dto.server.common.transactions_transactionscurrent.EnumCreditDebitIndicator;
import com.example.accounts.dto.server.common.transactions_transactionscurrent.ResponseAccountTransactionsDTO;
import com.example.accounts.dto.server.error.ResponseErrorMetaSingleDTO;
import com.example.accounts.dto.server.overdraftlimits.ResponseAccountOverdraftLimitsDTO;
import com.example.accounts.dto.server.reservedbalances.ResponseReservedBalancesDTO;
import org.eclipse.microprofile.openapi.annotations.Components;
import org.eclipse.microprofile.openapi.annotations.OpenAPIDefinition;
import org.eclipse.microprofile.openapi.annotations.enums.ParameterIn;
import org.eclipse.microprofile.openapi.annotations.enums.SchemaType;
import org.eclipse.microprofile.openapi.annotations.enums.SecuritySchemeType;
import org.eclipse.microprofile.openapi.annotations.headers.Header;
import org.eclipse.microprofile.openapi.annotations.info.Contact;
import org.eclipse.microprofile.openapi.annotations.info.Info;
import org.eclipse.microprofile.openapi.annotations.info.License;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.security.OAuthFlow;
import org.eclipse.microprofile.openapi.annotations.security.OAuthFlows;
import org.eclipse.microprofile.openapi.annotations.security.OAuthScope;
import org.eclipse.microprofile.openapi.annotations.security.SecurityScheme;
import org.eclipse.microprofile.openapi.annotations.servers.Server;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
