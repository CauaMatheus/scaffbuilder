# Decisões de design do scaffbuilder

Registro das decisões tomadas antes da implementação, com o motivo de cada uma.
Quando uma decisão mudar, edite o item e anote a data. Não apague o motivo antigo sem substituí-lo.
Os números (D1, D2, …) são estáveis: decisões novas recebem o próximo número livre, mesmo que fiquem numa seção do meio.

Última atualização: 2026-12-12.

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

**D3. A geração é determinística.**
A mesma entrada (specs + projeto) produz os mesmos bytes: coleções ordenadas por chave estável, sem timestamps nem IDs aleatórios. Testes de snapshot garantem isso.
Motivo: regerar o projeto (D4) precisa produzir um diff limpo.

**D4. O código gerado é regenerável e fica separado do código do dev.**
- `src/generated/java` e `src/generated/resources` pertencem ao scaffbuilder: são apagadas e recriadas a cada geração. O `build-helper-maven-plugin` registra essas pastas no build. Antes de extrair um zip novo, apague `src/generated`; extrair por cima deixaria para trás classes que não são mais geradas.
- `src/main` é do dev; depois da primeira geração, o zip nunca escreve nela.
- Regras de negócio que o mapeamento não expressa entram por hooks. O service gerado chama uma interface de hooks em pontos fixos: antes e depois de cada chamada, antes de devolver a resposta e, com streaming (D30), a cada item. A implementação padrão é gerada com `@DefaultBean` e não faz nada; uma implementação do dev em `src/main` a substitui.
- A config gerada fica em `META-INF/microprofile-config.properties` (prioridade 100). O `application.properties` do dev (prioridade 250) sobrescreve qualquer valor dela.
- Arquivos iniciais (`pom.xml`, `application.properties`, `.gitignore`, README) só entram no zip quando a opção "incluir arquivos iniciais" está marcada, e ela vem marcada só na primeira geração. Nas seguintes, a tela lista as dependências e os plugins que o `pom.xml` precisa ter e destaca o que mudou desde a geração anterior.
Motivo: specs e mapeamentos mudam; regerar tem que ser seguro e não pode apagar trabalho manual.

**D34. Arquivo de projeto.**
JSON com versão de formato, contendo as specs embutidas, os mapeamentos, o layout do canvas e as opções de geração. As chaves são gravadas em ordem estável. A tela salva automaticamente no navegador e permite exportar e importar. O zip gerado inclui o arquivo de projeto, para que o projeto Java carregue a própria origem e possa ser regerado a partir dela.
Motivo: o browser não guarda o caminho dos arquivos arrastados; a ordem estável dá diff limpo no git.
O formato está em `packages/core/src/project.ts` (versão 4): as specs embutidas, com as configurações de cada secundária (D43), e, para cada operação da principal, um fluxo com as chamadas (e suas condições), os "Para cada", as ligações, as listas com streaming desligado e o layout (posições e tamanhos dos nós, campos abertos ou fechados). Os nós fixos se chamam `input`, `output` e `context`; as chamadas, `call-N`, e os "Para cada", `loop-N`, com números nunca reaproveitados para os ids ficarem estáveis. Arquivos de versões anteriores são migrados ao abrir (a versão 1 era o formato provisório do app web, com ids em português).

**D35. Evolução das specs.**
Quando uma spec já usada é trocada por uma versão nova (ex.: Accounts 2.5.0 → 2.5.1), as operações são casadas por `operationId` (ou método + path) e os campos pelo caminho. Um mapeamento cuja origem ou destino sumiu fica marcado como quebrado e bloqueia a geração até ser resolvido. A tela mostra o que mudou entre as duas versões.
No casamento por método + path, os nomes dos parâmetros são ignorados (`/accounts/{accountId}` casa com `/accounts/{id}`), e uma operação encontrada assim conta como renomeada: as chamadas a ela e, na principal, a chave do fluxo passam a usar o `operationId` novo. Antes de aplicar, a tela mostra as operações renomeadas, removidas e novas e quantas referências passariam a apontar para algo que não existe. Nada é apagado.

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

**D10. Transformações: um catálogo neutro de funções e também código livre.**
O catálogo (conversão de tipo, formatação de decimal e data, concatenação, constante, default, coalesce) é implementado por cada Factory.
Cada trecho de código livre fica marcado com a linguagem em que foi escrito; o núcleo o guarda sem interpretar. A assinatura sai das ligações do nó: as entradas ligadas viram parâmetros tipados e a saída ligada vira o tipo de retorno. Em Java, o trecho vira um método privado do mapper (ou um método `default` da interface, com MapStruct; ver D17).
O browser não compila Java: erros no trecho aparecem ao compilar o projeto gerado. Ao gerar para outra linguagem, esses nós aparecem como pendentes e bloqueiam a geração.

**D11. Endpoint da principal sem mapeamento responde 501 com um TODO.** Campo obrigatório da saída sem origem gera aviso na tela e TODO no código.
Um objeto ligado inteiro cobre os campos dele; ligado só em parte, cada campo obrigatório dele precisa de origem. Uma lista ou união com algum campo interno ligado conta como coberta. A mesma regra vale para os campos obrigatórios da requisição de cada chamada a uma secundária.
A validação (`packages/core/src/validate.ts`) separa o que impede a geração (erro: referência que não existe, ligação na direção errada, destino com duas ligações, ciclo) do que gera com TODO ou com conversão pendente (aviso) e do que só chama atenção (nota).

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

**D13. A segurança de cada operação é modelada como alternativas (OU) de esquemas combinados (E).** Um esquema só declarado em `securitySchemes` não é tratado como exigido.

**D14. A autenticação de cada secundária é escolhida na tela:** nenhuma, apiKey, basic, bearer fixo, client credentials, repasse do token recebido, ou um `TokenProvider` implementado pelo dev (necessário para authorization code). mTLS é configurado por client.
Enquanto a pessoa não escolhe, vale a sugestão tirada da spec: o tipo de esquema mais usado entre as operações (na primeira alternativa de cada uma). apiKey, basic e bearer viram o mesmo tipo; OAuth2 só com client credentials vira client credentials, com a URL de token e os escopos fixos (escopos com parâmetro, como `consent:consentId`, ficam de fora); authorization code e OpenID Connect viram `TokenProvider`, e a tela explica que "repassar o token" serve quando o token recebido na principal vale para a secundária. A spec não decide sozinha porque não diz como o serviço gerado obtém o token. Escolher "nenhuma" para uma API cuja spec exige autenticação gera aviso.
**Segredos nunca ficam no projeto.** Senha, chave de API, token fixo e client secret são lidos de variáveis de ambiente cujos nomes saem do nome no código da API (`CONSENTS_CLIENT_ID`, `CONSENTS_CLIENT_SECRET`); a tela mostra esses nomes.
Motivo: o arquivo de projeto é exportado, versionado no git e vai dentro do zip gerado (D34).

**D15. `application/jwt` (JWS) é tratado por um filtro que assina o corpo JSON**, fora do núcleo.

## Código gerado (Java/Quarkus)

**D39. Referência de boas práticas: os geradores do próprio Quarkus, como base e não como verdade.**
- Estrutura do projeto: o que o `quarkus create app` (code.quarkus.io) gera — `pom.xml` com o BOM da plataforma, Maven Wrapper, Dockerfiles, perfis de build.
- Clients e modelos: as convenções do Quarkus OpenAPI Generator (Quarkiverse) — mapeamento de tipos, chaves de config dos clients, provedores de autenticação.
Onde uma decisão deste documento diverge do que esses geradores fazem, vale a decisão.

**D16. Modelo de execução bloqueante, com virtual threads (`@RunOnVirtualThread`).**
Chamadas em paralelo usam um helper gerado (`Parallel.map`) que mantém a ordem, respeita o limite de concorrência e cancela o resto no primeiro erro.
Motivo: o código livre (D10) pode bloquear sem risco; o código gerado é lido e regerado com frequência, e o estilo sequencial é mais legível e mais fácil de depurar que cadeias de `Uni`. Uma variante reativa pode vir depois como outra implementação das Factories, sem mudar o núcleo.

**D17. Mappers em Java puro ou MapStruct, configurável.**
Com MapStruct, o mapper é uma interface `@Mapper(componentModel = "cdi")` e o código livre vira um método `default` dela.

**D18. DTOs são `record` por padrão.**
Variantes de `oneOf` também são records, implementando uma sealed interface com `@JsonTypeInfo(use = DEDUCTION)`. Classe só quando há herança real: `allOf` que acrescenta propriedades próprias a um `$ref`, porque record não pode estender outra classe.

**D19. Reaproveitar um DTO entre APIs é opcional e vem desligado por padrão.**
O scaffbuilder detecta pares de schemas iguais e a pessoa liga o reaproveitamento por par (ou "sempre que possível"). A tela mostra os trade-offs e riscos antes de ligar.
Critério de igualdade: mesmos nomes de propriedade no JSON, mesmos tipos (recursivamente), mesmos campos obrigatórios e mesmos valores de enum. Descrição, exemplo e restrições (`pattern`, `maxLength`) não entram; valem as anotações da principal.
Risco: se uma das specs mudar, o reaproveitamento deixa de valer ao regerar; surgem uma classe e um mapper novos, e código manual que usava a classe compartilhada pode precisar de ajuste.
Motivo do padrão: o mapeamento copia referências, não dados; reaproveitar o DTO economiza só as "cascas" dos objetos (cerca de 3% da memória numa lista grande). O benefício real é gerar menos código, e é assim que a tela apresenta a opção. Para economizar memória, ver D29 a D31.

**D20. O pacote de uma classe gerada depende só das specs, nunca dos mapeamentos.**
Consequência: os clients das secundárias ficam sempre em `client/<api>`, nos dois layouts, mesmo quando só uma funcionalidade os usa.
Motivo: o código do dev (D4) importa classes geradas. Se um mapeamento novo pudesse mover uma classe de pacote (por exemplo, de dentro de uma funcionalidade para `shared` quando uma segunda funcionalidade passasse a usá-la), regerar quebraria os `import` do código manual. Ligando o pacote apenas às specs, uma classe só muda de lugar quando a spec muda, e essa mudança é visível e esperada.

**D21. A organização de pacotes é configurável: por camada ou por funcionalidade.** A tela mostra a árvore real do projeto aberto nos dois formatos.
Regra comum: todo DTO pertence a exatamente uma API. Nenhum DTO é compartilhado entre APIs, a não ser pelo reaproveitamento opcional (D19). `shared` nunca recebe DTO de secundária.
Motivo da regra: `Meta`, `Links` e `Error` variam entre APIs. No corpus do Open Finance há 3 formatos de `Meta`, 5 de `Links` e 3 de erro, às vezes com o mesmo nome.
- **Por camada:** `api/` (resources), `service/` (services e hooks), `mapper/`, `dto/server/` (DTOs da principal), `dto/clients/<api>/` (DTOs de cada secundária), `client/<api>/` (client, filtro de autenticação e tradução de erros de cada secundária) e `shared/` (só infraestrutura: erros, segurança, contexto, transformações, paralelismo, streaming, JWS).
- **Por funcionalidade:** um pacote por tag da principal (resource, service, hooks, mapper e `dto/` com os DTOs da principal usados só ali), `client/<api>/` com os próprios `dto/`, `shared/dto/` só com DTOs da principal usados por mais de uma funcionalidade, e o restante de `shared/` com infraestrutura.

**D22. Nomes.**
O `operationId` é o nome do método (renomeável na tela). Há um resource e um service por tag; operações sem tag são agrupadas pelo primeiro segmento do path. Há um DTO por schema, mesmo quando dois schemas são idênticos. Schemas inline recebem nome sintético determinístico.
Colisão: quando duas classes geradas de APIs diferentes teriam o mesmo nome simples, cada classe de secundária envolvida recebe o prefixo da sua API (`AccountsMetaDTO`, `ConsentsMetaDTO`); a classe da principal nunca recebe prefixo. O prefixo vem do nome no código da API (D43), que também dá nome ao pacote do client e precisa ser único.
Motivo de não usar o identificador da API no projeto: ele sai do título inteiro (`api-consents-open-finance-brasil`) e daria prefixos como `ApiConsentsOpenFinanceBrasilMetaDTO`. O nome no código sai do mesmo título sem o sufixo depois do traço e sem a palavra "API" (`consents`) e pode ser editado.
Consequência: adicionar uma API nova pode criar uma colisão e renomear uma classe de uma secundária que já existia. A tela mostra essas renomeações antes de gerar.

**D23. Erros.** A resposta de sucesso é o primeiro 2xx. Erros viram `ApiException` mais um `ExceptionMapper` que monta o envelope de erro da spec. Cada secundária tem uma tabela editável que traduz os erros dela para os da principal.
Cada regra vai de um status (`404`), uma faixa (`4XX`), `timeout` ou `default` para um status da principal. A tabela padrão é 404 → 404, 4XX → 500, 5XX → 500 e timeout → 504: um recurso que não existe na secundária continua "não encontrado"; os outros erros dela são falha do serviço, não do cliente. Um status de destino que não está declarado em todas as operações da principal que chamam aquela API gera aviso.

**D24. Tipos.**
- `integer` com `format: int32` (ou sem formato) → `Integer`; `format: int64` → `Long`. Sempre os tipos wrapper (`Integer`, `Long`, `Boolean`), nunca primitivos.
- `enum` → um `enum` Java de verdade.
- `format: date` → `LocalDate`; `format: date-time` → `LocalDateTime` em UTC. Na leitura, qualquer fuso é convertido para UTC; na escrita, o valor sai com `Z` (formato que a spec do Open Finance exige). Um serializador e um desserializador gerados garantem isso, sem depender do comportamento padrão do Jackson. Risco aceito: o instante é preservado, mas o fuso original se perde.
- `format: uuid` → `UUID`.
- Valores monetários (`x-cds-type: AmountString`, ou `string` com `format: double`) ficam `String`.
- Formato desconhecido cai no tipo base.

**D36. Bean Validation em todos os DTOs.**
As anotações saem das restrições da spec (`required`, `minLength`/`maxLength`, `pattern`, `minimum`/`maximum`, `minItems`/`maxItems`). Os `pattern` do OpenAPI seguem a sintaxe de regex do JavaScript; o gerador confere se cada um é válido em Java e avisa quando não é.
Quando a validação roda:
- entrada da principal: sempre;
- saída da principal: só nos perfis de dev e teste, para pegar erro de mapeamento sem custo em produção;
- resposta de cada secundária: só quando a opção daquela API estiver ligada; vem desligada.
Motivo: validar cada resposta (e cada item, com streaming) custa CPU e alocação (D29) e deixa o serviço frágil a pequenas mudanças de contrato das secundárias.

**D42. Enums são rígidos dos dois lados.**
Um valor fora do enum na entrada da principal é rejeitado com 400. Um valor fora do enum na resposta de uma secundária é um erro daquela secundária e segue a tabela de tradução de erros (D23).
Mapear o enum de uma API para o enum de outra exige uma tabela de valores no nó de transformação (ex.: `"CC"` → `CONTA_DEPOSITO_A_VISTA`). A tabela precisa cobrir todos os valores do enum de origem; a geração confere isso e bloqueia se faltar algum.

**D37. Observabilidade com OpenTelemetry** (`quarkus-opentelemetry`): tracing, métricas e logs. O `x-fapi-interaction-id` é repassado às secundárias e registrado nos spans.
A escolha fica atrás de uma opção da Factory Java, para que trocar de ferramenta no futuro não mexa no núcleo.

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
- na v1, nada de chamadas a outras APIs por item dentro do stream.
Em endpoints com streaming, os hooks recebem um item por vez (retornar `null` descarta o item), e os campos fora do array (como `links` e `meta`) são escritos depois dele.
Trade-off aceito: depois do primeiro byte o status 200 já foi enviado. Se a secundária falhar no meio da lista, a conexão é abortada e o cliente recebe uma resposta incompleta, sem o envelope de erro da spec. Por isso o código gerado faz antes do primeiro byte tudo o que pode falhar.
A verificar na implementação: se o REST client do Quarkus entrega o corpo da resposta como stream sem lê-lo inteiro antes. Se não entregar, os endpoints com streaming usam o `java.net.http.HttpClient` do JDK.
No núcleo, isso é uma análise: para cada lista da resposta da principal montada item a item, ele diz se o streaming é possível e, se não for, por quê. A tela mostra "streaming", "sem streaming" (desligado pela pessoa) ou "em memória" (com o motivo). O streaming vem ligado quando é possível e pode ser desligado lista a lista; a escolha fica no arquivo de projeto.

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

**D41. O repositório do scaffbuilder fica no GitHub, público, sob a licença Apache-2.0.** CI no GitHub Actions.
Motivo da licença: é a mesma do Quarkus e inclui concessão de patentes.

**D28. Front:** React, Vite, TypeScript, React Flow (`@xyflow/react`), Zustand e Tailwind. A interface fica em português.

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
