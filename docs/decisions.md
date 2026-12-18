# Decisões de design do scaffbuilder

Registro das decisões tomadas antes da implementação, com o motivo de cada uma.
Quando uma decisão mudar, edite o item e anote a data. Não apague o motivo antigo sem substituí-lo.
Os números (D1, D2, …) são estáveis: decisões novas recebem o próximo número livre, mesmo que fiquem numa seção do meio.

Última atualização: 2026-12-18.

## O que o scaffbuilder faz

Uma tela com React Flow onde a pessoa arrasta arquivos OpenAPI 3.0 (`.yml`/`.yaml`).
Uma das APIs é a **principal**: o contrato que o serviço gerado expõe (o "server").
As outras são **secundárias**: as APIs que o serviço gerado chama (os "clients").
A pessoa mapeia, no canvas, campos entre a principal e as secundárias, e o scaffbuilder gera um projeto Java 25 + Quarkus 3.40 com resources, services, DTOs, mappers e clients.

## Arquitetura do gerador

**D1. O núcleo roda em TypeScript, no browser. Não há backend.**
Motivo: um único deploy estático, o mesmo modelo de tipos no canvas e no gerador, e determinismo fácil de testar com snapshots. O núcleo também roda em Node, o que permite uma CLI no futuro.

**D2. A geração de código passa por Factories definidas como interfaces.**
O núcleo produz um modelo neutro (operações, tipos, segurança, mapeamentos e a ordem das chamadas). Cada linguagem ou framework é uma implementação das Factories; o primeiro alvo é Java 25 + Quarkus 3.40.
Motivo: suportar outro alvo sem mexer no núcleo.
Como funciona (2026-12-13): `GeneratorFactory` (`packages/core/src/generation/factory.ts`) cria seis partes, cada uma um `ArtifactGenerator`: DTOs, clients, endpoints, services, mappers e projeto (build, configuração e infraestrutura). `generateProject` só gera quando o plano (D44) não tem erro, junta os arquivos das partes nessa ordem e os ordena pelo caminho. O alvo Java fica em `packages/java-quarkus`. A tela lista os alvos em `apps/web/src/generation/targets.ts`, e as opções de cada alvo vão no arquivo de projeto (formato 5, campo `generation`).

**D3. A geração é determinística.**
A mesma entrada (specs + projeto) produz os mesmos bytes: coleções ordenadas por chave estável, sem timestamps nem IDs aleatórios. Testes de snapshot garantem isso.
Motivo: regerar o projeto (D4) precisa produzir um diff limpo.
O zip não tem compressão, tem data fixa (1980-01-01) e não tem pasta raiz: os mesmos arquivos dão os mesmos bytes, e ele é extraído direto no projeto.

**D4. O código gerado é regenerável e fica separado do código do dev.**
- `src/generated/java` e `src/generated/resources` pertencem ao scaffbuilder: são apagadas e recriadas a cada geração. O `build-helper-maven-plugin` registra essas pastas no build. Antes de extrair um zip novo, apague `src/generated`; extrair por cima deixaria para trás classes que não são mais geradas.
- `src/main` é do dev; depois da primeira geração, o zip nunca escreve nela.
- Regras de negócio que o mapeamento não expressa entram por hooks. O service gerado chama uma interface de hooks em pontos fixos: antes e depois de cada chamada, antes de devolver a resposta e, com streaming (D30), a cada item. A implementação padrão é gerada com `@DefaultBean` e não faz nada; uma implementação do dev em `src/main` a substitui.
- A config gerada fica em `META-INF/microprofile-config.properties` (prioridade 100). O `application.properties` do dev (prioridade 250) sobrescreve qualquer valor dela.
- Arquivos iniciais (`pom.xml`, `application.properties`, `.gitignore`, README) só entram no zip quando a opção "incluir arquivos iniciais" está marcada, e ela vem marcada só na primeira geração. Nas seguintes, a tela lista as dependências e os plugins que o `pom.xml` precisa ter e destaca o que mudou desde a geração anterior.
Motivo: specs e mapeamentos mudam; regerar tem que ser seguro e não pode apagar trabalho manual.
Como funciona: os hooks de cada grupo da principal são uma interface `<Grupo>Hooks` com métodos `default` (`beforeCall`, `afterCall` e, por operação, um que recebe o contexto, os parâmetros da requisição (D49) e o corpo antes de ele ser devolvido; com streaming, também um por item, D30); `Default<Grupo>Hooks` é o `@DefaultBean`. O projeto do scaffbuilder vai em `src/generated/scaffbuilder.json`. Depois do primeiro download, a tela desmarca "incluir arquivos iniciais".
Ainda não implementado: a lista das dependências do `pom.xml` que mudaram desde a geração anterior.

**D34. Arquivo de projeto.**
JSON com versão de formato, contendo as specs embutidas, os mapeamentos, o layout do canvas e as opções de geração. As chaves são gravadas em ordem estável. A tela salva automaticamente no navegador e permite exportar e importar. O zip gerado inclui o arquivo de projeto, para que o projeto Java carregue a própria origem e possa ser regerado a partir dela.
Motivo: o browser não guarda o caminho dos arquivos arrastados; a ordem estável dá diff limpo no git.
O formato está em `packages/core/src/project.ts` (versão 6): as specs embutidas, com as configurações de cada secundária (D43), o alvo e as opções da geração (D2), e, para cada operação da principal, um fluxo com as chamadas (e suas condições), os "Para cada", as transformações (D10), as ligações, as listas com streaming desligado e o layout (posições e tamanhos dos nós, campos abertos ou fechados). Os nós fixos se chamam `input`, `output` e `context`; as chamadas, `call-N`, os "Para cada", `loop-N`, e as transformações, `transform-N`, com números nunca reaproveitados para os ids ficarem estáveis. Arquivos de versões anteriores são migrados ao abrir (a versão 1 era o formato provisório do app web, com ids em português).

**D35. Evolução das specs.**
Quando uma spec já usada é trocada por uma versão nova (ex.: Accounts 2.5.0 → 2.5.1), as operações são casadas por `operationId` (ou método + path) e os campos pelo caminho. Um mapeamento cuja origem ou destino sumiu fica marcado como quebrado e bloqueia a geração até ser resolvido. A tela mostra o que mudou entre as duas versões.
No casamento por método + path, os nomes dos parâmetros são ignorados (`/accounts/{accountId}` casa com `/accounts/{id}`), e uma operação encontrada assim conta como renomeada: as chamadas a ela e, na principal, a chave do fluxo passam a usar o `operationId` novo. Antes de aplicar, a tela mostra as operações renomeadas, removidas e novas e quantas referências passariam a apontar para algo que não existe. Nada é apagado.

**D44. Plano de geração neutro.** Antes de chamar uma Factory, o núcleo monta um plano (`packages/core/src/generation/plan.ts`) com o que não depende da linguagem: os grupos da principal (D22), os endpoints com e sem fluxo (D11), as chamadas por etapa e os "Para cada" como unidades (D6, D9), as secundárias e operações chamadas com as configurações efetivas (D43), os tipos de cada API e, com projeção, as propriedades usadas (D31), e o tipo do envelope de erro (D23). Erros da validação dos fluxos e das configurações bloqueiam a geração; fluxos vazios são ignorados.
Projeção: tipos com herança, uniões e objetos com propriedades adicionais tipadas ficam sempre completos; o campo final de uma ligação entra inteiro; a lista de um "Para cada" só garante os tipos, e os campos do item entram pelas ligações deles.
Na v1, um "Para cada" que percorre uma lista de dentro de outra lista ou de outro "Para cada" bloqueia a geração.
Motivo: cada alvo novo reaproveita essa análise, e os testes do plano não dependem de Java.

## Canvas e mapeamento

**D5. O canvas tem dois layouts, escolhidos por configuração:** um canvas por endpoint da principal, ou um canvas único.

**D6. O mapeamento vai em três direções:** entrada da principal → requisição da secundária, resposta da secundária → saída da principal, e resposta de uma secundária → requisição de outra.
A ordem das chamadas sai do grafo, e chamadas sem dependência entre si rodam em paralelo.

**D7. Existe um nó Contexto como origem de dados:** URI da requisição, data/hora atual, headers recebidos, claims e escopos do token (inclusive escopos dinâmicos como `consent:{consentId}`) e constantes.

**D8. Arrays são mapeados campo a campo na v1.**

**D9. Fan-out e condicional entram na v1.**
- Fan-out: um nó de grupo "Para cada" roda o subgrafo uma vez por item de um array, com limite de concorrência configurável por API.
- Condicional: uma guarda simples (campo, operador, valor) decide se uma chamada acontece; quando não acontece, os campos que viriam dela ficam `null`. Condições mais complexas usam o nó de código livre. A escolha de variante de um `oneOf` usa o mesmo mecanismo.
Motivo: sem fan-out, arrays de saída montados a partir de várias chamadas não podem ser mapeados no canvas; a própria spec do Accounts do Open Finance tem um caso de chamada condicional (`hasReservedBalance` → `/reserved-balances`).
Como funciona (formato do projeto versão 3):
- Um "Para cada" percorre uma lista de origem (da resposta de uma chamada ou da entrada da principal) e pode ter uma lista de resultado, que recebe um elemento por item. As chamadas colocadas dentro dele rodam uma vez por item.
- Um campo de item só pode ir para uma chamada do mesmo "Para cada" ou para os itens da lista de resultado. O resultado de uma chamada que roda por item também só pode ir para dentro do mesmo "Para cada" ou para a lista de resultado.
- Sem "Para cada", uma lista de destino pode ser montada item a item a partir de uma lista de origem (D8), desde que todos os itens venham da mesma lista. Um valor único ligado a um campo de item é repetido em todos os itens.
- A condição de uma chamada é campo + operador (é igual a, é diferente de, é um destes, é verdadeiro, é falso, existe, não existe) + valor. O campo da condição conta como dependência para as etapas (D6); um campo obrigatório que vem de uma chamada condicional gera aviso, porque pode ficar sem valor.
O limite de concorrência fica nas configurações de cada API (D43) e vale para as chamadas a ela dentro de um "Para cada"; o padrão é 10.
Ainda não implementado: a escolha da variante de um `oneOf` por condição.
Na geração, o limite de um "Para cada" é o menor entre os das APIs chamadas dentro dele.

**D10. Transformações: um catálogo neutro de funções e também código livre.**
O catálogo (conversão de tipo, formatação de decimal e data, concatenação, constante, default, coalesce) é implementado por cada Factory.
Cada trecho de código livre fica marcado com a linguagem em que foi escrito; o núcleo o guarda sem interpretar. A assinatura sai das ligações do nó: as entradas ligadas viram parâmetros tipados e a saída ligada vira o tipo de retorno. Em Java, o trecho vira um método privado do mapper (ou um método `default` da interface, com MapStruct; ver D17).
O browser não compila Java: erros no trecho aparecem ao compilar o projeto gerado. Ao gerar para outra linguagem, esses nós aparecem como pendentes e bloqueiam a geração.
Como funciona (2026-12-17):
- **O nó.** Cada transformação é um nó do fluxo (`transform-N`) com entradas (`in:<nome>`) e uma saída (`out:valor`). É uma função pura: o valor é calculado onde a saída é usada, no escopo de quem usa. Dentro de um "Para cada" ou de uma lista pareada ela roda por item sem ficar dentro do grupo, e a saída pode alimentar outra transformação.
- **A validação** (`packages/core/src/transforms.ts`) trata o nó como transparente: uma ligação que sai dele conta como se viesse das origens das entradas, para as regras de listas, "Para cada", pareamento e streaming. As etapas atravessam o nó: uma chamada que recebe um valor transformado de outra depende dela. Ciclos entre transformações são erro, e a condição de uma chamada não pode usar a saída de uma transformação.
- **Tipos.** "Formatar número", "Formatar data" e "Concatenar" saem texto. "Valor padrão" e "Primeiro não nulo" saem com o tipo da entrada; as outras entradas de "Primeiro não nulo" são convertidas para o tipo da primeira, como numa ligação. "Constante", "Tabela de valores" e "Código livre" saem com o tipo do campo que recebe a saída; quando a saída só vai para outra transformação, "Constante" sai texto. A ligação que sai de uma transformação converte como qualquer outra (D45).
- **Sem "Converter".** O catálogo teve um "Converter" até a revisão de 2026-12-17; ele saiu porque a ligação passou a converter sozinha (D45). Projetos que o usavam são migrados ao abrir: a origem passa a ligar direto nos destinos, com um aviso.
- **O catálogo:**

| Função | O que faz | Regras |
|---|---|---|
| Formatar número | número, ou texto com número, com casas decimais e arredondamento | — |
| Formatar data | padrão do `DateTimeFormatter`, em UTC | — |
| Concatenar | separador, ignorando entradas nulas | — |
| Constante | valor fixo | conferido pelo tipo do destino |
| Valor padrão | valor quando a entrada vem nula | conferido pelo tipo da entrada |
| Primeiro não nulo | o primeiro valor não nulo | entradas do mesmo tipo |
| Tabela de valores | troca o valor de um enum pelo de outro | D42 |
| Código livre | entradas nomeadas, trecho Java | o trecho é o corpo de um método; uma expressão sozinha ganha `return` |

- **Falha de leitura.** Ler um número de um texto em "Formatar número" (e uma data/hora de parâmetro em "Formatar data") segue a regra de falha das ligações (D45).
- **Em Java**, as funções simples viram uma expressão (`Transforms.formatNumber`, `formatDate`, `concat`, `firstNonNull`, `Objects.requireNonNullElse`, literais); as conversões que podem falhar usam `Transforms.convert` com o tradutor de erro de quem mandou o dado. A tabela de valores vira um método estático no mapper com um `switch` que cobre todos os valores de origem. O código livre vira outro método estático, com as entradas como parâmetros tipados e o tipo do destino como retorno. Código livre marcado com outra linguagem bloqueia a geração.
- **Onde é usado.** Nos cenários de referência: a tabela de valores no `tipo` do Resumo e no `type` do Accounts; constantes no header `x-v` e no `meta` do Accounts; e as nove funções no Casos difíceis. Todas foram verificadas em execução.
- **Na tela**, "+ Transformação" (no canto do canvas) acrescenta o nó de uma função no meio da área visível. O nó mostra as entradas com o tipo do que está ligado nelas e a saída com o tipo resultante. O editor de cada função fica no próprio nó:
  - "Formatar número": casas decimais e arredondamento;
  - "Formatar data": padrão;
  - "Concatenar": separador e entradas;
  - "Constante" e "Valor padrão": valor;
  - "Tabela de valores": um seletor por valor de origem, com "preencher os de mesmo nome";
  - "Código livre": nomes das entradas e o trecho.

  Os problemas do nó aparecem nele mesmo e no painel de problemas. A condição de uma chamada não aceita ligação vinda de uma transformação.

**D45. A ligação converte sozinha quando os tipos são diferentes** (revisto em 2026-12-17).
Ligar dois campos do mesmo tipo é atribuição direta. Ligar tipos diferentes faz a ligação converter antes, quando dá:
- **sem perda:** números para tipos mais largos, qualquer valor para texto (data/hora em UTC com `Z`), data/hora para data, enum para enum de outra API quando todos os valores de origem existem no destino, listas desses casos e objetos inteiros entre APIs, casando as propriedades pelo nome no JSON;
- **lendo o valor:** texto para número, booleano, data, data/hora, UUID ou enum (pelo valor), e números que estreitam (decimal para inteiro, int64 para int32). Essas podem falhar com o valor que chegar. A falha vira erro de quem mandou o dado: a tabela de erros da secundária (D23), ou 400 se veio da requisição ou do Contexto. A exceção só vai para o log.

O que a ligação não converte sozinha precisa de uma transformação (D10): enums com valores diferentes (tabela de valores, D42), objeto para valor simples, data para data/hora e valores sem tipo. Sem ela, o campo sai `null` com um TODO e um aviso.
No canvas, a cor da ligação diz o caso: compatível, conversão automática, precisa de transformação, ou objeto/lista inteira. Uma conversão que pode falhar aparece também como nota nos problemas.
Motivo da revisão: pedido na revisão do código gerado. A pessoa liga os campos pensando no dado, e o "Converter" do catálogo só repetia o que a ligação já indica.
Risco aceito: uma ligação errada entre tipos diferentes (um nome ligado a um campo numérico) compila e só falha em execução, com o dado real. A cor da ligação e a nota nos problemas são o aviso.
Antes (até 2026-12-17): só as conversões sem perda eram automáticas, e as que podem falhar exigiam um nó "Converter". O motivo era que conversões que podem falhar, geradas sem a pessoa pedir, esconderiam erros; a regra de falha acima responde a isso, porque o valor inválido não passa calado.

**D11. Endpoint da principal sem mapeamento responde 501 com um TODO.** Campo obrigatório da saída sem origem gera aviso na tela e TODO no código.
Um objeto ligado inteiro cobre os campos dele; ligado só em parte, cada campo obrigatório dele precisa de origem. Uma lista ou união com algum campo interno ligado conta como coberta. A mesma regra vale para os campos obrigatórios da requisição de cada chamada a uma secundária.
A validação (`packages/core/src/validate.ts`) separa o que impede a geração (erro: referência que não existe, ligação na direção errada, destino com duas ligações, ciclo) do que gera com TODO ou com conversão pendente (aviso) e do que só chama atenção (nota).
Como funciona: uma operação sem fluxo vira um método do hook do grupo cujo padrão lança 501; o dev implementa o endpoint sobrescrevendo esse método em `src/main`, sem editar código gerado.

**D43. Configurações por API.**
Cada secundária tem um painel com o que a spec não diz e a geração precisa saber. Tudo tem padrão, e o arquivo de projeto guarda só o que a pessoa mudou:
- nome no código (D22): pacote do client e prefixo em colisões; padrão tirado do título da spec;
- endereço: um dos `servers` da spec (o primeiro, por padrão, com as variáveis substituídas pelo valor padrão) ou uma URL própria; a config gerada deixa trocar por ambiente;
- autenticação (D14) e mTLS;
- chamadas: timeout (padrão 10 s) e limite de concorrência no "Para cada" (D9, padrão 10);
- DTOs: projeção (D31) e validação das respostas (D36, desligada);
- tradução de erros (D23).
A principal não tem esse painel: ela é o contrato exposto, e o que é dela (validação do token, D12) sai da própria spec. As configurações ficam em `packages/core/src/settings.ts`, que também calcula os valores efetivos e valida nome, endereço, autenticação, timeout, concorrência e a tabela de erros. Trocar uma spec por outra versão (D35) mantém as configurações.

## Segurança

**D12. O próprio Quarkus valida o token da principal**, com `quarkus-oidc` (JWKS do `openIdConnectUrl`) e checagem de escopo por operação.
Como funciona: com OpenID Connect ou OAuth2 na principal, a config gerada aponta `quarkus.oidc.auth-server-url` para o `openIdConnectUrl` (sem `/.well-known/openid-configuration`) e lê os papéis da claim `scope`. Cada operação protegida ganha `@Authenticated` e `scopes.require(...)`: basta uma alternativa, e cada alternativa exige todos os seus escopos (D13). Um escopo parametrizado (`consent:consentId`) aceita qualquer valor depois de `consent:`, e esse valor vai para o Contexto (`context.scope("consentId")`).
Ainda não implementado: conferir a segurança de uma principal que use apiKey ou basic.

**D13. A segurança de cada operação é modelada como alternativas (OU) de esquemas combinados (E).** Um esquema só declarado em `securitySchemes` não é tratado como exigido.

**D14. A autenticação de cada secundária é escolhida na tela:** nenhuma, apiKey, basic, bearer fixo, client credentials, repasse do token recebido, ou um `TokenProvider` implementado pelo dev (necessário para authorization code). mTLS é configurado por client.
Enquanto a pessoa não escolhe, vale a sugestão tirada da spec: o tipo de esquema mais usado entre as operações (na primeira alternativa de cada uma). apiKey, basic e bearer viram o mesmo tipo; OAuth2 só com client credentials vira client credentials, com a URL de token e os escopos fixos (escopos com parâmetro, como `consent:consentId`, ficam de fora); authorization code e OpenID Connect viram `TokenProvider`, e a tela explica que "repassar o token" serve quando o token recebido na principal vale para a secundária. A spec não decide sozinha porque não diz como o serviço gerado obtém o token. Escolher "nenhuma" para uma API cuja spec exige autenticação gera aviso.
**Segredos nunca ficam no projeto.** Senha, chave de API, token fixo e client secret são lidos de variáveis de ambiente cujos nomes saem do nome no código da API (`CONSENTS_CLIENT_ID`, `CONSENTS_CLIENT_SECRET`); a tela mostra esses nomes.
Motivo: o arquivo de projeto é exportado, versionado no git e vai dentro do zip gerado (D34).
Como funciona: cada client é uma interface do REST client com `configKey` igual ao nome no código. apiKey, basic, bearer e TokenProvider viram um `ClientRequestFilter` (`<Api>Auth`) que lê os segredos da config, preenchida com variáveis de ambiente sem valor padrão: se faltar uma, a chamada falha com uma mensagem clara. Client credentials usa `quarkus-oidc-client` com `@OidcClientFilter`; o repasse usa `@AccessToken`. O `TokenProvider` gerado é uma interface com uma implementação `@DefaultBean` que falha até existir a do dev. O header `Authorization` (ou o da apiKey) que a spec declara não vira parâmetro do client, porque a autenticação já o envia.

**D15. `application/jwt` (JWS) é tratado por um filtro que assina o corpo JSON**, fora do núcleo.

## Código gerado (Java/Quarkus)

**D39. Referência de boas práticas: os geradores do próprio Quarkus, como base e não como verdade.**
- Estrutura do projeto: o que o `quarkus create app` (code.quarkus.io) gera — `pom.xml` com o BOM da plataforma, Maven Wrapper, Dockerfiles, perfis de build.
- Clients e modelos: as convenções do Quarkus OpenAPI Generator (Quarkiverse) — mapeamento de tipos, chaves de config dos clients, provedores de autenticação.
Onde uma decisão deste documento diverge do que esses geradores fazem, vale a decisão.
Como funciona: o `pom.xml` segue o do `quarkus create app` da 3.40.2 (compiler 3.15.0, surefire 3.5.6, `quarkus-junit`, perfil `native`), mais o `build-helper-maven-plugin` 3.9.0 para `src/generated/java` e `src/generated/resources`. As extensões entram conforme o projeto precisa (OIDC, OIDC client, repasse de token, OpenTelemetry); a de documentação OpenAPI (D47) entra sempre.
Ainda não implementado: o Maven Wrapper, porque o zip ainda não marca arquivos como executáveis.

**D16. Modelo de execução bloqueante, com virtual threads (`@RunOnVirtualThread`).**
Chamadas em paralelo usam um helper gerado (`Parallel.map`) que mantém a ordem, respeita o limite de concorrência e cancela o resto no primeiro erro.
Motivo: o código livre (D10) pode bloquear sem risco; o código gerado é lido e regerado com frequência, e o estilo sequencial é mais legível e mais fácil de depurar que cadeias de `Uni`. Uma variante reativa pode vir depois como outra implementação das Factories, sem mudar o núcleo.
Como funciona: `Parallel.map` pega a vaga do limite antes de criar cada tarefa, para nunca existirem mais tarefas que o limite (D29). `Tasks` roda cada tarefa numa virtual thread com o contexto da requisição (CDI e segurança) e, na primeira falha, cancela as outras. Dentro de um "Para cada", as chamadas da mesma etapa rodam em sequência: o paralelismo vem dos itens, e assim o limite de concorrência vale de verdade. Fora dele, unidades da mesma etapa rodam em paralelo.

**D17. Mappers em Java puro ou MapStruct, configurável.**
Com MapStruct, o mapper é uma interface `@Mapper(componentModel = "cdi")` e o código livre vira um método `default` dela.
Ainda não implementado: só Java puro.

**D18. DTOs são `record` por padrão.**
Variantes de `oneOf` também são records, implementando uma sealed interface com `@JsonTypeInfo(use = DEDUCTION)`. Classe só quando há herança real: `allOf` que acrescenta propriedades próprias a um `$ref`, porque record não pode estender outra classe.
Como funciona: records, classes e interfaces levam o sufixo `DTO`; enums não. Um enum de texto cujos valores já são nomes de constante Java (`CDI`, `CONTA_CORRENTE`) é um enum simples: o `name()` é o valor da spec, sem campo, construtor nem fábricas (revisão de 2026-12-18). Os outros (valores como `"sim"`, `"1 dia"`, ou enums de número) guardam o valor da spec (`@JsonValue`), rejeitam valor desconhecido no `@JsonCreator` (D42) e têm `fromString` para parâmetros JAX-RS. A interface de uma união só é `sealed` quando todas as variantes estão no mesmo pacote, como o Java exige fora de módulos; com `discriminator` ela usa o nome da variante, sem ele, `DEDUCTION`. Uma variante que não é objeto deixa o campo como `Object`, com aviso. Classes com herança têm campos `final`, construtor `@JsonCreator` com todas as propriedades e acessores no estilo record (`nome()`), para o mapper tratar record e classe do mesmo jeito. DTOs de secundárias têm `@JsonIgnoreProperties(ignoreUnknown = true)`, por causa da projeção (D31).
Formato (revisão de 2026-12-13): nos records e nos campos das classes, cada anotação fica na sua linha e as propriedades são separadas por uma linha em branco. Motivo: com várias restrições (D36) e a documentação (D47), uma propriedade por linha fica longa demais para ler e para comparar no diff.
Enum simples (revisão de 2026-12-18): pedido na revisão, porque nos enums do Open Finance os valores já são os nomes das constantes, e o construtor, o campo e os métodos não acrescentavam nada. Nos cenários de referência, 17 dos 18 enums ficaram simples (no Accounts, todos os 11); só o `ResponseEnum` do cenário casos (`"sim"`, `"não"`, `"1 dia"`) continua com valor. A conversão entre enums usa `name()`/`valueOf` no enum simples e `value()`/`fromValue` no outro. O `@Schema` do enum simples não repete os valores: o smallrye os lê das constantes.
Risco tratado: o Jackson aceita, num enum simples, o índice da constante como valor (`0`, `"1"`). Por isso o `JacksonCustomizer` gerado liga `FAIL_ON_NUMBERS_FOR_ENUMS`, e o enum continua rígido (D42). Verificado em execução: antes do ajuste, `"situacao": 0` passava com 201; depois, dá 400, como `"sim"`, `""` e `"XYZ"`; vindo de uma secundária, `0`, `"1"` e `"credito"` viram erro dela pela tabela (D23).

**D19. Reaproveitar um DTO entre APIs é opcional e vem desligado por padrão.**
O scaffbuilder detecta pares de schemas iguais e a pessoa liga o reaproveitamento por par (ou "sempre que possível"). A tela mostra os trade-offs e riscos antes de ligar.
Critério de igualdade: mesmos nomes de propriedade no JSON, mesmos tipos (recursivamente), mesmos campos obrigatórios e mesmos valores de enum. Descrição, exemplo e restrições (`pattern`, `maxLength`) não entram; valem as anotações da principal.
Risco: se uma das specs mudar, o reaproveitamento deixa de valer ao regerar; surgem uma classe e um mapper novos, e código manual que usava a classe compartilhada pode precisar de ajuste.
Motivo do padrão: o mapeamento copia referências, não dados; reaproveitar o DTO economiza só as "cascas" dos objetos (cerca de 3% da memória numa lista grande). O benefício real é gerar menos código, e é assim que a tela apresenta a opção. Para economizar memória, ver D29 a D31.
Ainda não implementado.

**D20. O pacote de uma classe gerada depende só das specs, nunca dos mapeamentos.**
Consequência: os clients das secundárias ficam sempre em `client/<api>`, nos dois layouts, mesmo quando só uma funcionalidade os usa.
Motivo: o código do dev (D4) importa classes geradas. Se um mapeamento novo pudesse mover uma classe de pacote (por exemplo, de dentro de uma funcionalidade para `shared` quando uma segunda funcionalidade passasse a usá-la), regerar quebraria os `import` do código manual. Ligando o pacote apenas às specs, uma classe só muda de lugar quando a spec muda, e essa mudança é visível e esperada.

**D21. A organização de pacotes é configurável: por camada ou por funcionalidade.** A tela mostra a árvore real do projeto aberto nos dois formatos.
Regra comum: todo DTO pertence a exatamente uma API. Nenhum DTO é compartilhado entre APIs, a não ser pelo reaproveitamento opcional (D19). `shared` nunca recebe DTO de secundária.
Motivo da regra: `Meta`, `Links` e `Error` variam entre APIs. No corpus do Open Finance há 3 formatos de `Meta`, 5 de `Links` e 3 de erro, às vezes com o mesmo nome.
- **Por camada:** `api/` (resources), `service/` (services, com os hooks em `service/hook/`, D53), `mapper/`, `dto/server/` (DTOs da principal, numa pasta por recurso, D48), `dto/clients/<api>/` (DTOs de cada secundária, também por recurso, D53), `client/<api>/` (client, filtro de autenticação e tradução de erros de cada secundária) e `shared/` (só infraestrutura, num subpacote por papel, D52).
- **Por funcionalidade:** um pacote por tag da principal (resource, service, mapper, `hook/` com os hooks e `dto/` com os DTOs da principal usados só ali), `client/<api>/` com os próprios `dto/`, `shared/dto/` só com DTOs da principal usados por mais de uma funcionalidade, e o restante de `shared/` com infraestrutura, nos mesmos subpacotes por papel (D52).
Como funciona: por funcionalidade, um DTO da principal fica no pacote da funcionalidade quando só as operações dela o alcançam pela spec, e em `shared.dto` nos outros casos (D20). Nos dois layouts, dentro desse pacote, cada DTO da principal vai para a pasta do recurso (D48). Classes por grupo: `<Grupo>Resource`, `<Grupo>Service`, `<Grupo>Hooks` e `<Grupo>Mapper`; por secundária: `<Api>Client`, `<Api>Errors` e `<Api>Auth`.

**D48. DTOs da principal separados por recurso** (revisão do código gerado, 2026-12-13).
Dentro do pacote dos DTOs da principal (`dto/server` por camada; o `dto` da funcionalidade ou `shared/dto` por funcionalidade), cada DTO vai para uma pasta conforme os recursos que o usam. O recurso de uma operação é o último segmento fixo do path: `/accounts/{accountId}/balances` → `balances`; `/accounts` e `/accounts/{accountId}` → `accounts`. Um recurso usa um DTO quando o alcança pela spec a partir das suas operações: parâmetros, corpo e respostas, descendo por propriedades, heranças e variantes.
- usado por um recurso: `<recurso>/`;
- por dois ou três: `common/<recurso>_<recurso>[_<recurso>]/`, com os nomes em ordem alfabética;
- por mais de três: `common/`;
- só em respostas de erro: `error/`.
Um recurso chamado `common` ou `error` ganha um número (`error2`). As pastas têm nomes em inglês, como os outros pacotes gerados (`shared`, `server`, `clients`).
No Accounts 2.5.1 ficam `accounts` (7), `balances` (5), `overdraftlimits` (5), `reservedbalances` (8), `common/transactions_transactionscurrent` (8), `common` (3: `Links`, `Meta`, `MetaOnlyRequestDateTime`) e `error` (2), no lugar de 38 arquivos numa pasta só.
Motivo: pedido na revisão do código gerado. Com dezenas de DTOs numa pasta, é difícil achar os de um endpoint. A regra depende só da spec, como pede o D20. O limite de três recursos para uma pasta própria dentro de `common` foi escolhido na revisão; no corpus do Open Finance, nenhuma spec passa de três dessas pastas.
Alternativa considerada: agrupar pela raiz, o tipo da resposta de que o DTO faz parte. Manteria juntos os DTOs de endpoints que devolvem o mesmo tipo, mas os nomes das pastas viriam dos nomes dos schemas.
Desde 2026-12-18 a mesma regra vale para os DTOs das secundárias, e os enums ficam num subpacote `enums` dentro da pasta (D53).
Riscos aceitos:
- Uma classe muda de pacote sempre que muda o conjunto de recursos que a usam, enquanto ele tiver até três recursos (1→2, 2→3, 3→4), e não só quando deixa de ser exclusiva. Como no D20, isso só acontece quando a spec muda, mas quebra os `import` do código em `src/main` que usa a classe.
- O último segmento junta paths diferentes com o mesmo nome. Isso acontece em 4 das 25 specs do Open Finance. Na maioria é a mesma entidade (`/pix/payments` e `/consents/{consentId}/pix/payments`), mas em Customers `/personal/identifications` e `/business/identifications` caem na mesma pasta, e em Enrollments `authorise` junta dois fluxos de consentimento.
- Specs com poucos recursos continuam com pastas grandes: no Automatic Payments 3.0.0-beta.1, uma pasta fica com 98 DTOs.
- Uma união só é `sealed` quando todas as variantes ficam no mesmo pacote (D18); com mais pastas, isso fica menos frequente.

**D22. Nomes.**
O `operationId` é o nome do método (renomeável na tela). Há um resource e um service por tag; operações sem tag são agrupadas pelo primeiro segmento do path. Há um DTO por schema, mesmo quando dois schemas são idênticos. Schemas inline recebem nome sintético determinístico.
Colisão: quando duas classes geradas de APIs diferentes teriam o mesmo nome simples, cada classe de secundária envolvida recebe o prefixo da sua API (`AccountsMetaDTO`, `ConsentsMetaDTO`); a classe da principal nunca recebe prefixo. O prefixo vem do nome no código da API (D43), que também dá nome ao pacote do client e precisa ser único.
Motivo de não usar o identificador da API no projeto: ele sai do título inteiro (`api-consents-open-finance-brasil`) e daria prefixos como `ApiConsentsOpenFinanceBrasilMetaDTO`. O nome no código sai do mesmo título sem o sufixo depois do traço e sem a palavra "API" (`consents`) e pode ser editado.
Consequência: adicionar uma API nova pode criar uma colisão e renomear uma classe de uma secundária que já existia. A tela mostra essas renomeações antes de gerar.
Um enum cujo nome coincidiria com um tipo usado no código gerado (`Response`, `List`, `Path`…) ganha o sufixo `Enum`.

**D23. Erros.** A resposta de sucesso é o primeiro 2xx. Erros viram `ApiException` mais um `ExceptionMapper` que monta o envelope de erro da spec. Cada secundária tem uma tabela editável que traduz os erros dela para os da principal.
Cada regra vai de um status (`404`), uma faixa (`4XX`), `timeout` ou `default` para um status da principal. A tabela padrão é 404 → 404, 4XX → 500, 5XX → 500 e timeout → 504: um recurso que não existe na secundária continua "não encontrado"; os outros erros dela são falha do serviço, não do cliente. Um status de destino que não está declarado em todas as operações da principal que chamam aquela API gera aviso.
Como funciona: `<Api>Errors` traduz o status pela tabela na ordem status exato, faixa, `default` e, sem regra, 500. O timeout usa a regra `timeout`, senão `default`, senão 504. Uma resposta que não pode ser lida ou não segue o contrato (inclusive enum desconhecido, D42) usa `default`, senão 500. O cliente da principal recebe código e título do status e um detalhe genérico, sem nomes de sistemas internos; a API e o status originais vão para o log.
O envelope de erro é o tipo mais usado nas respostas de erro da principal, preenchido nos campos com nome de código, título, detalhe ou mensagem e data/hora; sem tipo reconhecível, sai `{"code", "message"}`. Para mudar o envelope, o dev estende `ErrorResponses` em `src/main`.
Ainda não implementado: o erro de validação da entrada no envelope da spec (hoje o Quarkus responde 400 no formato dele).

**D24. Tipos.**
- `integer` com `format: int32` (ou sem formato) → `Integer`; `format: int64` → `Long`. Sempre os tipos wrapper (`Integer`, `Long`, `Boolean`), nunca primitivos.
- `enum` → um `enum` Java de verdade.
- `format: date` → `LocalDate`; `format: date-time` → `LocalDateTime` em UTC. Na leitura, qualquer fuso é convertido para UTC; na escrita, o valor sai com `Z` (formato que a spec do Open Finance exige). Um serializador e um desserializador gerados garantem isso, sem depender do comportamento padrão do Jackson. Risco aceito: o instante é preservado, mas o fuso original se perde.
- `format: uuid` → `UUID`.
- Valores monetários (`x-cds-type: AmountString`, ou `string` com `format: double`) ficam `String`.
- Formato desconhecido cai no tipo base.
- `number` sem formato → `BigDecimal`; `format: float` → `Float`; `format: double` → `Double`.
- Em parâmetros de path, query e header, `date-time` fica `String`, porque o conversor do JAX-RS não aceita o `Z`.
- A data/hora do Contexto (`now`) não tem fração de segundo: padrões comuns, como os do Open Finance, não a aceitam.
- O JSON de saída omite campos nulos: no OpenAPI 3.0, `null` só vale com `nullable: true`.

**D36. Bean Validation em todos os DTOs.**
As anotações saem das restrições da spec (`required`, `minLength`/`maxLength`, `pattern`, `minimum`/`maximum`, `minItems`/`maxItems`). Os `pattern` do OpenAPI seguem a sintaxe de regex do JavaScript; o gerador confere se cada um é válido em Java e avisa quando não é.
Quando a validação roda:
- entrada da principal: sempre;
- saída da principal: só nos perfis de dev e teste, para pegar erro de mapeamento sem custo em produção;
- resposta de cada secundária: só quando a opção daquela API estiver ligada; vem desligada.
Motivo: validar cada resposta (e cada item, com streaming) custa CPU e alocação (D29) e deixa o serviço frágil a pequenas mudanças de contrato das secundárias.
Como funciona: um `pattern` sem `^...$` vira `(?s).*(?:pattern).*`, porque o `@Pattern` casa a string inteira e o do OpenAPI casa em qualquer posição. Construções que só existem no JavaScript (`[^]`, `\u{...}`, nome de grupo com `_`) e regex inválida são ignoradas, com aviso. Limites exclusivos, e limites não inteiros em campos inteiros, viram `@DecimalMin`/`@DecimalMax` com o valor da spec (`inclusive = false` quando exclusivos); os demais limites de inteiros são `@Min`/`@Max`. Até a revisão de 2026-12-13 os exclusivos viravam ±1 (`@Min(1)` para `minimum: 0` exclusivo), o que valida igual mas faria a documentação (D47) mostrar um limite diferente da spec. Em listas e mapas, `@Valid` e as restrições dos itens vão no tipo do item (`List<@Valid ItemDTO>`, `List<@Size(max = 3) String>`), como pede o Hibernate Validator 9. Campo `required` com `nullable: true` não ganha `@NotNull`.

**D42. Enums são rígidos dos dois lados.**
Um valor fora do enum na entrada da principal é rejeitado com 400. Um valor fora do enum na resposta de uma secundária é um erro daquela secundária e segue a tabela de tradução de erros (D23).
Mapear o enum de uma API para o enum de outra exige uma tabela de valores no nó de transformação (ex.: `"CC"` → `CONTA_DEPOSITO_A_VISTA`). A tabela precisa cobrir todos os valores do enum de origem; a geração confere isso e bloqueia se faltar algum.
Como funciona (2026-12-17): a validação aponta como erro valor de origem fora da tabela ou apontando para valor que não existe no destino, e como aviso o valor da tabela que não existe mais na origem. Em Java, a tabela é um `switch` exaustivo num método estático do mapper (D10).

**D47. O serviço gerado publica a própria documentação OpenAPI, montada das anotações** (revisão do código gerado, 2026-12-13).
O projeto usa `quarkus-smallrye-openapi`, e o código gerado leva as anotações do MicroProfile OpenAPI para que o Quarkus monte em `/q/openapi` um documento equivalente à spec da principal.
- Resources: `@Operation` (operationId, resumo, descrição), `@Tag`, `@SecurityRequirementsSet` por alternativa de segurança, um `@APIResponse` por resposta declarada e o `@RequestBody` do corpo, todos no método; o `@Parameter` de cada parâmetro fica no record de parâmetros (D49). O resumo e a descrição ficam no `@Operation`; o Javadoc do método saiu, para não repetir o texto.
- `shared/openapi/package-info.java` tem o `@OpenAPIDefinition`: info (com contato, licença e termos), servidores, tags, esquemas de segurança e os componentes que a spec reaproveita. Parâmetros, headers, corpos e respostas usados por `$ref` na spec viram `ref` para esses componentes, e o documento gerado mantém os mesmos `$ref`. Exceção: um parâmetro cujo componente tem nome diferente do parâmetro (no Open Finance, `xFapiInteractionId` para o header `x-fapi-interaction-id`) é escrito inteiro em cada operação, porque na anotação `name` é ao mesmo tempo a chave do componente e o nome do parâmetro.
- DTOs da principal: `@Schema(name = "<nome na spec>")`, sem o sufixo `DTO`, com a descrição, o exemplo, os valores do enum (só quando não é enum simples, D18) e as variantes da união. O exemplo vai em `examples`, porque `example` está deprecated desde o MicroProfile OpenAPI 4 (D51); num documento OpenAPI 3.0, o smallrye escreve o primeiro como o `example` do schema. Nas propriedades, o `@Schema` traz só o que o smallrye não deduz do tipo Java e do Bean Validation: descrição, exemplo, formato que o tipo Java não carrega, o `pattern` original quando o `@Pattern` precisou ajustá-lo ou ignorá-lo (D36), `nullable`, `readOnly` etc. Datas e UUID levam `implementation = String.class` com o formato; sem isso o smallrye descreve `LocalDateTime`, `LocalDate` e `UUID` como schemas à parte. A descrição de um tipo da principal vai no `@Schema`, não no Javadoc.
- DTOs das secundárias não levam anotação de documentação: não fazem parte do contrato exposto.
- Config gerada: o documento sai na mesma versão da spec (`quarkus.smallrye-openapi.open-api-version`), e o Quarkus não acrescenta nada por conta própria (tags, resumos, servidor, segurança, resposta 400). Um filtro gerado (`shared/openapi/OpenApiPaths`) tira dos paths o caminho base: na spec ele faz parte da URL do servidor, e o Quarkus o repetiria em cada path.
Motivo: pedido na revisão do código gerado. O serviço passa a publicar o próprio contrato, e o documento vem do mesmo código que atende as requisições.
Alternativa considerada: servir a spec original como arquivo estático (`META-INF/openapi.yaml`). Seria idêntica por construção e não precisaria de anotações, mas a documentação não sairia do código.
Trade-offs: o código gerado cresce (no Accounts, o resource tem cerca de 930 linhas e o `package-info` cerca de 490, por causa das descrições longas da spec); as descrições com várias linhas viram text blocks. O documento fica em `/q/openapi` também em produção, que é o padrão do Quarkus; para escondê-lo, `quarkus.smallrye-openapi.enabled=false` no `application.properties`. O Swagger UI só existe em dev.
Como é verificado: `pnpm check:java` grava o documento no build e o compara com a spec (`scripts/openapi-diff.ts`, também em `node scripts/compare-openapi.ts`). A comparação é semântica: segue `$ref`, junta `allOf` e ignora a ordem. Diferenças aceitas, cada uma com o motivo no script: `integer` sem formato sai `int32` (D24); um schema inline pode virar schema nomeado; uma união de objetos pode ganhar `type: object`; headers `Accept`, `Content-Type` e `Authorization` declarados como parâmetro somem, como manda o OpenAPI 3.0.

**D49. Parâmetros de path, query e header chegam num record por operação** (revisão do código gerado, 2026-12-16).
O método do resource recebe `@Valid @BeanParam <Operação>Params params`. O record fica em `api/params/` (por funcionalidade, em `<funcionalidade>/params/`) e tem um componente por parâmetro, com a anotação JAX-RS do lugar de onde ele vem (`@PathParam`, `@QueryParam`, `@HeaderParam`), o `@Parameter` da documentação (D47) e o Bean Validation (D36). Cada anotação fica na sua linha, como nos DTOs. O corpo continua como parâmetro do método (`@NotNull @Valid CorpoDTO body`), e o `@RequestBody` da documentação vai para o método.
O mesmo record segue até o fim (revisão de 2026-12-16): o resource chama `service.op(context, params[, body])`, e o service e os hooks recebem `params`. Isso vale para o hook da operação sem fluxo e para o hook chamado antes de devolver a resposta, que antes não recebia os parâmetros. O service lê cada valor do record (`params.page()`). Um mapper que usa um parâmetro recebe o record inteiro.
Motivo: pedido na revisão do código gerado, porque o resource ficou poluído. Com um bloco por parâmetro, o resource do Accounts tinha cerca de 930 linhas; com o record, 375; e repassando o record ao service, 316. Com o record nos hooks, uma regra escrita em `src/main` também vê o que chegou na requisição.
Como funciona: um erro de validação aponta o campo como `<operação>.params.<parâmetro>`. Um componente de record não pode ter o nome de um método de `Object` (`hashCode`, `toString`…, JLS 8.10.1); esses nomes ganham um número (`hashCode2`), nos records de parâmetros e nos DTOs.
Verificado: compila nos quatro cenários, a documentação continua equivalente à spec. Em execução:
- o parâmetro de path chega à secundária e, por um mapper, ao corpo da resposta;
- um header obrigatório ausente dá 400;
- um valor além do `maxLength` dá 400.

**D37. Observabilidade com OpenTelemetry** (`quarkus-opentelemetry`): tracing, métricas e logs. O `x-fapi-interaction-id` é repassado às secundárias e registrado nos spans.
A escolha fica atrás de uma opção da Factory Java, para que trocar de ferramenta no futuro não mexa no núcleo.
A observabilidade pode ser desligada nas opções da geração; em dev e teste ela vem desligada, porque não costuma haver coletor.
Ainda não implementado: o repasse do `x-fapi-interaction-id`.

**D38. JVM como alvo padrão; imagem nativa como opção do usuário.**
A tela mostra os trade-offs antes de trocar: a imagem nativa usa menos memória e sobe mais rápido, mas o build é lento, o throughput de pico costuma ser menor, o GC no GraalVM CE/Mandrel é o Serial (o que pesa com taxas altas de alocação) e a flag do D32 só vale na JVM.

## Memória e desempenho

**D29. Uso de memória é requisito do código gerado.** Quando mais de uma estratégia de geração é possível, o gerador escolhe por padrão a que aloca menos.
Motivo: o serviço gerado pode receber centenas de requisições por segundo (referência: 800 req/s), e há secundárias que devolvem dezenas de milhares de itens numa única resposta. O que conta é o custo por item multiplicado pela carga: a taxa de alocação (itens/s × bytes por item) e a memória viva (requisições em andamento × memória por requisição).

**D30. Streaming ligado por padrão no nó "Para cada"** quando a lista vem da resposta de uma secundária e as restrições abaixo são satisfeitas.
O código gerado lê um item, mapeia, escreve na saída e passa ao próximo; a memória por requisição fica fixa, qualquer que seja o tamanho da lista. Quando a principal pagina sobre uma secundária que devolve tudo, os itens anteriores à página são pulados sem virar objeto e a leitura para ao completar a página.
Restrições, conferidas na geração (o canvas mostra o motivo quando alguma falha):
- o array de saída vem item a item de um único array de entrada; filtrar item a item é permitido, ordenar ou agregar a lista inteira não;
- o mapeamento de cada item só usa o próprio item, o nó Contexto e resultados de chamadas concluídas antes do stream (a ordem dos campos na resposta da secundária não é garantida);
- a resposta não é `application/jwt`, porque o filtro do D15 precisa do corpo inteiro;
- na v1, nada de chamadas a outras APIs por item dentro do stream;
- a chamada de onde a lista vem não pode estar dentro de um "Para cada", e nenhuma outra chamada, condição ou "Para cada" pode usar a resposta dela, porque ela é lida uma vez só, enquanto a saída é escrita (2026-12-17);
- nenhum header da resposta pode vir da mesma resposta da lista: os headers saem antes do corpo (2026-12-17).
Em endpoints com streaming, os hooks recebem um item por vez (retornar `null` descarta o item), e os campos fora do array (como `links` e `meta`) são escritos depois dele.
Trade-off aceito: depois do primeiro byte o status 200 já foi enviado. Se a secundária falhar no meio da lista, a conexão é abortada e o cliente recebe uma resposta incompleta, sem o envelope de erro da spec. Por isso o código gerado faz antes do primeiro byte tudo o que pode falhar.
Verificado em 2026-12-17: o REST client do Quarkus 3.40 entrega o corpo como `InputStream` sem lê-lo inteiro antes. Com uma secundária que mandava 5 pedaços com 1 s de intervalo, a chamada voltou em 117 ms e o primeiro byte chegou junto, enquanto a resposta só terminava aos 5,1 s. Por isso o `HttpClient` do JDK não foi necessário, e os clients mantêm a autenticação e a tradução de erros.
No núcleo, isso é uma análise: para cada lista da resposta da principal montada item a item, ele diz se o streaming é possível e, se não for, por quê. A tela mostra "streaming", "sem streaming" (desligado pela pessoa) ou "em memória" (com o motivo). O streaming vem ligado quando é possível e pode ser desligado lista a lista; a escolha fica no arquivo de projeto.
Como funciona (2026-12-17):
- o client da secundária ganha um método `<operação>Stream` que devolve `InputStream`;
- o service faz a chamada antes de tudo, de modo que um erro HTTP dela ainda vira a resposta de erro da spec, e devolve `RestResponse<StreamingOutput>`;
- dentro do `StreamingOutput`, `JsonStreams.Reader` (gerado em `shared/json`) percorre o corpo da secundária com o `JsonParser` do Jackson e entrega cada item. O item passa pelo mapper do item (`<operação>Item`), pelo hook do item (`null` descarta), pela validação da saída em dev e teste, e é escrito por `JsonStreams.Writer`;
- os campos da resposta da secundária fora da lista ficam guardados e são lidos depois como o DTO dela, sem a lista. O resto do corpo da principal é montado por esse DTO (o mapper monta a lista vazia), passa pelo hook da resposta e é escrito depois da lista;
- erros de leitura (conexão, JSON inválido, enum desconhecido) seguem a tabela da secundária (D23). Antes do primeiro byte enviado, viram a resposta de erro; depois, a conexão é interrompida;
- a resposta comum e o `@APIResponse` (D47) não mudam: o documento OpenAPI continua igual.
Medido no cenário Resumo, com heap de 48 MB:
- 300 mil lançamentos (36 MB de JSON) responderam 200 em 1,3 s; sem streaming, o mesmo endpoint deu `OutOfMemoryError` e respondeu 500 depois de 84 s;
- com a secundária lenta, o primeiro byte saiu em 1,15 s, logo depois do primeiro pedaço dela, e não ao fim dos 5 s;
- uma queda no meio cortou a resposta (cliente recebe JSON incompleto); JSON inválido logo no início virou 500 no envelope da spec.
Ainda não implementado:
- pular os itens anteriores à página quando a principal pagina sobre uma secundária que devolve tudo;
- mais de uma lista com streaming por endpoint (as outras são montadas em memória, com aviso);
- itens que são listas ou mapas.

**D31. Projeção ligada por padrão, configurável por API.** O DTO de uma secundária só tem os campos que algum mapeamento usa; o parser pula os outros sem criar objetos. Um campo pode ser marcado como "manter no DTO" para uso em hooks.
A escolha por API ("só os campos usados" ou "todos os campos da spec") está nas configurações (D43); a marcação "manter no DTO" por campo ainda não foi implementada.
Motivo: corta cerca de 30% da memória por item numa resposta típica, e vale também dentro do streaming. Adicionar um mapeamento só acrescenta campos; remover um que um hook usava quebra na compilação, não em produção.

**D32. O projeto gerado liga `-XX:+UseCompactObjectHeaders` nas opções da JVM.** No Java 25 é recurso de produção, mas não vem ligado por padrão. Reduz o cabeçalho de cada objeto de 12 para 8 bytes, o que ajuda código que cria muitos objetos pequenos.

**D33. Teste de carga do código gerado na v1.** O repositório do scaffbuilder gera endpoints de referência (D40), roda contra secundárias simuladas que devolvem listas pequenas e enormes, aplica uma taxa constante de requisições e mede taxa de alocação, memória e latência (p99) com o JFR.
Motivo: as decisões de memória acima vieram de estimativas. O teste troca estimativas por medições e mostra quando uma mudança no gerador piora o código gerado.
Na v1, os cenários usam secundárias JSON, inclusive uma com dezenas de milhares de itens numa única resposta. Taxa, tamanho das listas e distribuição entre endpoints são parâmetros do cenário. O cenário com XML entra junto com o suporte a XML.

## OpenAPI

**D25. Suporte a OpenAPI 3.0.x.** Extensões `x-` são preservadas no modelo neutro e cada Factory usa as que conhece. `allOf` de um `$ref` mais um objeto só com descrição é tratado como alias. O parser tolera erros comuns em specs reais (como o escopo `openId` com I maiúsculo) e avisa em vez de falhar.
Na v1, os corpos de requisição e resposta são só JSON (`application/json` e variantes como `; charset=utf-8`), além do envelope JWS do D15. Uma operação cujo corpo só existe em outro formato, como XML, aparece no canvas marcada como não suportada e não pode ser mapeada. XML está em "Adiado".

## Projeto e entrega

**D26. A entrega é um `.zip` para extrair no projeto** (ver D4 para o que extrair e quando).

**D27. Fixtures de teste.**
- As 55 specs do Open Finance Brasil, fixadas num commit pelo `fixtures/openapi/open-finance-brasil/manifest.json` (commit de origem e sha256 de cada arquivo).
- Os YAMLs do Open Finance **não** vão para o repositório público: os repositórios de origem não declaram licença. Vão o `manifest.json` e um script que baixa as specs do commit fixado e confere o sha256; o CI guarda os arquivos em cache.
- Specs sintéticas, escritas para o projeto, cobrem o que o corpus não cobre: http bearer e basic, apiKey em header exigida, `discriminator`, `additionalProperties` com schema, `$ref` externo, multipart, e as APIs fictícias dos cenários do D40.

**D40. Cenários de referência** para os testes de snapshot e o teste de carga (D33):
- (A) Principal: Accounts 2.5.1. Secundária: um Core Banking fictício em JSON (spec sintética).
- (B) Principal: uma API fictícia de "resumo financeiro do cliente" (spec sintética). Secundárias: Consents 3.4.0, Accounts 2.5.1, Credit Cards Accounts 2.4.0 e Customers 2.3.0, do Open Finance.
- (C) Casos difíceis: uma spec sintética com palavras reservadas, enum com nome de tipo Java, herança, união com discriminador e restrições, para a geração Java.

**D41. O repositório do scaffbuilder fica no GitHub, público, sob a licença Apache-2.0.** CI no GitHub Actions.
Motivo da licença: é a mesma do Quarkus e inclui concessão de patentes.

**D46. O código gerado é verificado em três níveis.** Snapshots do projeto gerado dos cenários de referência (D40); `pnpm check:java`, que gera esses projetos, roda `mvn package` (compilação e build do Quarkus), falha se algo deprecated for usado (D51) e compara a documentação OpenAPI gerada com a spec da principal (D47), também no CI; e, ao mudar a geração, o serviço gerado rodando contra uma secundária simulada.
Motivo: os snapshots mostram o que mudou, mas só o Maven e a execução mostram se o código funciona. O teste em execução já pegou dois erros que compilavam: o módulo de datas do Quarkus sobrepondo o nosso e o `@Valid` em listas, descontinuado no Hibernate Validator 9.

**D28. Front:** React, Vite, TypeScript, React Flow (`@xyflow/react`), Zustand e Tailwind. A interface fica em português (o código, em inglês: D50).

**D50. O código fica em inglês; a tela, os problemas e os documentos, em português** (revisão do código gerado, 2026-12-17).
- Código gerado: comentários, Javadoc, README, `pom.xml`, `.properties`, Dockerfile, mensagens de log e as mensagens de erro que o serviço devolve (por exemplo, 501 "Operation X is not implemented yet." e 400 "A request value could not be converted.") ficam em inglês.
- O que vem da spec fica como veio: títulos das APIs, nomes de operações, schemas, propriedades e valores de enum, descrições e exemplos (no `@Schema`, no `@Operation` e no Javadoc dos DTOs das secundárias). O que a pessoa escreveu no projeto também: nomes das entradas de transformação, valores de tabela, constantes e código livre.
- Fonte do scaffbuilder: comentários, títulos de testes e saídas dos scripts ficam em inglês. A tela, os problemas e avisos mostrados ao usuário, a documentação em `docs/` e as mensagens de commit continuam em português (D28).
- Um TODO que o gerador escreve no código também vira aviso na tela, por isso o gerador recebe os dois textos (`{ code, ui }`): o primeiro, em inglês, vai para o código; o segundo, em português, para a tela.

Motivo: pedido na revisão do código gerado, porque muitas partes misturavam português e inglês. Os nomes do código já eram em inglês (identificadores, anotações, APIs do Quarkus), e os comentários em português no meio deles atrapalhavam a leitura.
O que ficou em português, de propósito:
- identificadores que fazem parte do formato do projeto salvo: a porta `valor` das transformações (`in:valor`, `out:valor`), o rótulo `variante<N>` nos caminhos de campo e os ids da migração da versão 1. Trocá-los mudaria o formato do arquivo e exigiria migrar os projetos salvos (D34);
- os padrões que reconhecem campos do envelope de erro (`codigo`, `titulo`, `mensagem`…), porque casam com os nomes das specs (D23).

Risco: um cliente da API gerada que dependesse do texto em português das mensagens de erro passa a receber inglês. Para mudar o corpo do erro, `ErrorResponses` pode ser estendido em `src/main` (D23).

**D51. O código gerado não usa nada deprecated** (revisão do código gerado, 2026-12-18).
Nem no Java, nem nas anotações, nem na configuração: sempre a forma atual da API. Deprecated só como último recurso, quando não houver alternativa, e registrado aqui com o motivo.
Motivo: pedido na revisão do código gerado. O que está deprecated tende a sumir na próxima versão maior (do Quarkus, do Jackson, do MicroProfile), e o projeto gerado quebraria na atualização.
Como é verificado: o `pnpm check:java` compila os cenários com os avisos de deprecated ligados (`-Dmaven.compiler.showDeprecation=true`) e falha se o javac ou o build do Quarkus apontar algum. Na revisão de 2026-12-18 o único uso era `@Schema(example = ...)`, trocado por `examples` (D47). O fonte do scaffbuilder também foi conferido: nenhuma API marcada `@deprecated` do React, do React Flow ou do Zustand, nem API deprecated do Node.

**D52. O pacote `shared` é dividido em subpacotes por papel** (revisão do código gerado, 2026-12-18).

| Subpacote | Classes |
|---|---|
| `call` | `CallInfo`, `Calls` |
| `concurrent` | `Parallel`, `Tasks` |
| `context` | `RequestContext`, `RequestContexts` |
| `error` | `ApiException`, `ApiExceptionMapper`, `ErrorResponses` |
| `json` | `JacksonCustomizer`, `JsonStreams`, `UtcDateTime` |
| `openapi` | `package-info` (`@OpenAPIDefinition`), `OpenApiPaths` |
| `security` | `Scopes` |
| `util` | `Guards`, `Nulls`, `Transforms` |
| `validation` | `OutputValidator`, `ResponseValidator` |

Um subpacote só aparece quando alguma classe dele é gerada: `security` só com OIDC na principal, `ResponseValidator` só com a validação da secundária ligada, `JsonStreams` só com streaming. Os nomes ficam no singular, como na biblioteca do Java (`java.util`, `java.security`).
Motivo: pedido na revisão do código gerado, porque o `shared` tinha cerca de 20 classes soltas. Agrupadas, dá para achar uma classe pelo papel e ver o que cada grupo faz.
Como funciona: o gerador guarda o subpacote de cada classe numa tabela (`SHARED_CLASSES` em `context.ts`), e todo o código gerado resolve o pacote por ela. Uma classe do `shared` que cita outra de outro subpacote ganha o import sozinha.
Risco: código em `src/main` que importa uma classe do `shared` (por exemplo, `RequestContext` ou `CallInfo` num hook) precisa trocar o import ao regerar um projeto anterior a esta mudança. O compilador aponta cada import quebrado.

**D53. Enums, DTOs das secundárias e hooks em subpacotes próprios** (revisão do código gerado, 2026-12-18).
- **Enums:** dentro de cada pasta de DTO (da principal ou de uma secundária), os enums vão para `enums/`. O nome fica no plural porque `enum` é palavra reservada do Java e não pode ser nome de pacote.
- **DTOs das secundárias:** `dto/clients/<api>/` (por funcionalidade, `client/<api>/dto/`) segue a regra de pastas por recurso da D48. Os recursos são calculados pela spec inteira da secundária, não pelas operações que os fluxos chamam: assim o pacote de um DTO não muda quando uma chamada nova é ligada (D20). Como a projeção (D31) só gera os tipos usados, uma pasta pode ter um só arquivo.
- **Hooks:** `<Grupo>Hooks` e `Default<Grupo>Hooks` ficam em `service/hook/` (por funcionalidade, `<grupo>/hook/`), separados do service, que orquestra as chamadas.

Motivo: pedido na revisão do código gerado, depois de medir as 24 specs do Open Finance como principal.
- A maior pasta de DTOs (`recurringconsents`, no automatic-payments) tinha 98 tipos; agora são 69 DTOs e 29 enums em `enums/`. Em `personals` (seguros), metade dos tipos eram enums (24 e 25).
- Uma API grande como secundária punha todos os DTOs usados numa pasta só, que podia passar de 100 tipos.
- Com 5 grupos (investments), o `service` tinha 15 arquivos; agora tem 5, e os hooks estão em `service/hook/`.

Não foram divididos `api/params`, `client/<api>` e `mapper`: no corpus, têm no máximo 9, 5 e 5 arquivos. Também não foram separados DTOs de request e de response: um DTO usado nos dois sentidos precisaria de uma terceira pasta, e a pasta por recurso já divide bem.
Risco: como na D52, código em `src/main` que importa um enum, um DTO de secundária ou um hook precisa trocar o import ao regerar um projeto anterior a esta mudança. Depois disso, o pacote só muda quando a spec muda.
Verificado: nenhuma interface de união perdeu o `sealed`; os cenários compilam sem nada deprecated, com a documentação equivalente à spec; e o resumo rodou contra um Core Bancário simulado, com as três chamadas, a tabela de enum, o streaming e o hook padrão (501).

## Em discussão

Nada no momento.

## Adiado para versões futuras

- **Secundária que responde em XML** (decidido em 2026-12-12: fora da v1; será resolvido, avaliado e testado numa versão futura).
  Caso real: uma API interna devolve todas as transações de uma conta (dezenas de milhares) numa única resposta XML, sem paginação.
  Proposta já discutida, a validar quando o caso for retomado:
  - parser e modelo neutro guardam o objeto `xml` do OpenAPI (`name`, `namespace`, `prefix`, `attribute`, `wrapped`); no canvas, atributos aparecem na mesma árvore de campos, marcados com `@`;
  - leitura com Jackson XML sobre StAX (Woodstox). JAXB fica de fora porque não cria records (D18). Validar casos de borda de records com Jackson XML (texto do elemento, listas sem agrupador); se algum falhar, só os DTOs desse caso viram classes;
  - streaming igual ao do JSON (D30): o leitor é posicionado em cada elemento de item e só aquele item é desserializado. Atributos do elemento que contém a lista chegam antes dos itens e podem ser usados no mapeamento de cada item;
  - parser protegido contra XXE: DTD e entidades externas desligadas, limites de expansão de entidades e de profundidade;
  - nulos: elemento ausente e `xsi:nil="true"` viram `null`; elemento vazio vira string vazia para texto e `null` para número e data.
  Custo a considerar: quando a principal pagina (máximo de 1.000 por página no Accounts) e a secundária devolve tudo, a página k lê k × 1.000 itens antes de parar. Ler as 40 páginas de 40 mil transações faz a secundária enviar cerca de 820 mil itens. Se a API interna aceitar filtro por período, mapear `fromBookingDate` e `toBookingDate` corta o volume na origem. Ao completar a página, o código fecha a conexão em vez de ler o resto.
  Perguntas em aberto: como essa API está descrita (OpenAPI com `application/xml`, XSD ou SOAP/WSDL); se aceita filtro por período; quantas das requisições por segundo vão a esse endpoint e qual o tamanho típico das listas; um trecho anonimizado da descrição e da resposta.
  Testes quando for retomado: specs sintéticas com XML (atributos, listas com e sem agrupador, namespaces), um arquivo de 40 mil transações e um cenário no teste de carga (D33).
- **Verificação de compilação do código livre (D10)** antes de gerar, com um compilador Java em WebAssembly no browser ou um backend.
- **Outras ferramentas de observabilidade** além do OpenTelemetry (D37).
- **Informações que a spec não expressa:** permissions por operação (no Open Finance, só no texto da `description`), regras como gerar outro `x-fapi-interaction-id` quando o recebido é inválido. Decidir se ficam só no arquivo de projeto do scaffbuilder ou também como extensões `x-scaff-*` no YAML.
- **CLI que aplica a geração direto no projeto**, em vez do `.zip`.
- **Variante reativa (Mutiny)** como outra implementação das Factories.
- **Retry e circuit breaker** (`smallrye-fault-tolerance`); na v1 há só timeout configurável por client.
- **Testes gerados** (`@QuarkusTest` com WireMock simulando as secundárias).
- **Transcodificação sem DTO por item:** copiar campos da entrada (JSON ou XML) direto para a saída, sem criar objetos, em endpoints com streaming e sem hook por item. Reduz a alocação por item para dezenas de bytes, ao custo de código gerado menos legível.
- **Chamadas a outras APIs por item dentro de um stream**, com janela limitada de itens em paralelo e escrita em ordem.
- **Streaming em respostas `application/jwt`**, assinando o corpo à medida que é escrito.
- **Opção "ler todas as páginas" no nó de chamada**, para secundárias paginadas (`links.next`, `page + 1` até `totalPages`, `pagination-key`). O caso real de hoje é uma única chamada que devolve tudo.
