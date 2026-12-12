# Geração de código: plano, estado e decisões de implementação

Documento de trabalho da etapa "Geração de código". Guarda o que foi feito, o que falta e as
decisões tomadas durante a implementação, para retomar sem perder nada. As decisões de design
estáveis ficam em [decisions.md](decisions.md); quando esta etapa terminar, as decisões da
seção "Decisões tomadas na implementação" devem ir para lá (com motivo) e este arquivo pode
encolher ou sumir.

Última atualização: 2026-12-12.

## Estado

Commits desta etapa (locais, **sem push**; o usuário pede o push quando quiser):

- `e67277e feat(core)`: interfaces das Factories, plano neutro de geração e zip determinístico.
- `5933d04 feat(core)`: alvo e opções de geração no projeto versão 5.
- Commit seguinte (`feat(java-quarkus)`): início do pacote `packages/java-quarkus` com contexto
  de nomes e tipos, DTOs, infraestrutura compartilhada, envelope de erro e arquivos do projeto;
  `scripts/generate-scenario.ts`.

Verificado:

- `pnpm test` (204 testes) e `pnpm typecheck` passavam antes do pacote Java.
- `node scripts/generate-scenario.ts accounts <pasta>` gera 67 arquivos; `mvn -q -B compile`
  nessa pasta **compila** (59 classes: DTOs das duas APIs + `shared`). Clients, resources,
  services e mappers ainda não são gerados (as partes devolvem lista vazia).

Ainda não feito no pacote Java: incluir `tsc -p packages/java-quarkus` e
`packages/java-quarkus/test` no script `typecheck` da raiz, testes, clients, endpoints,
services, mappers, tela.

## Lista de passos da etapa

1. ✅ Reler decisões e ver ferramentas (Java 25 Corretto, Maven 3.9.15, Quarkus CLI 3.35.2 em
   `~/.sdkman`; Quarkus 3.40.2 está no Maven Central).
2. ✅ Interfaces da Factory e plano neutro (`packages/core/src/generation/`).
3. ✅ Opções de geração no projeto (formato 5).
4. 🔶 Java: DTOs, enums e Bean Validation: gerados e compilando; faltam testes de snapshot.
5. ⬜ Java: clients, resources, services, mappers, hooks (config e `shared` já feitos).
6. ⬜ Zip na tela (painel "Gerar código") e testes de snapshot.
7. ⬜ Compilar os dois cenários, docs (decisions.md, README) e commits.

## Arquitetura

### Núcleo (`packages/core/src/generation/`)

- `factory.ts`: `GeneratorFactory<O, C>` com `defaultOptions`, `normalizeOptions`,
  `createContext(plan, options, report)` e as partes `createModelGenerator`,
  `createClientGenerator`, `createEndpointGenerator`, `createServiceGenerator`,
  `createMapperGenerator`, `createProjectGenerator` (cada uma `ArtifactGenerator<C>` com
  `generate(ctx): GeneratedFile[]`). `generateProject(plan, factory, options)` não gera nada se
  o plano tiver erro, junta os arquivos das partes nessa ordem, acusa caminho repetido
  (`generation-duplicate-path`) e ordena por caminho.
- `plan.ts`: `buildPlan(project, modelOf) → { plan?, diagnostics }`.
  - Sem principal legível: só o diagnóstico `generation-principal-missing`.
  - Fluxos vazios (sem chamadas, "Para cada" e ligações) são ignorados na validação.
  - Diagnósticos = `analyzeFlow` de cada fluxo + `validateSettings`; erro bloqueia.
  - `principal`: `codeName`, `groups` (primeira tag, ou primeiro segmento fixo do path, na
    ordem da spec), `types` (todos os tipos alcançados por todas as operações, inclusive
    respostas de erro, sempre completos), `errorType` (tipo mais usado nas respostas não-2xx).
  - `clients`: só secundárias chamadas; operações usadas na ordem da spec; configurações
    efetivas; tipos com projeção (D31); `headersUsed`.
  - Projeção: tipos com herança, uniões e objetos com `additionalProperties` tipado ficam
    sempre completos. Parâmetros das operações usadas: tipos completos. Corpo de requisição e
    resposta de sucesso entram mesmo sem propriedade. Cada ligação ou condição marca as
    propriedades atravessadas; o campo final usado como valor entra inteiro; a origem de um
    "Para cada" só garante os tipos.
  - `endpoints`: um por operação da principal. `implemented` = tem chamada ou ligação para a
    saída; senão 501 (D11). `calls` por etapa e número; `stages` = unidades de primeiro nível
    (chamada fora de loop, ou "Para cada" com chamadas na etapa da primeira chamada de dentro);
    `loops` com etapas internas e `concurrency` = menor limite entre as APIs chamadas dentro.
  - "Para cada" com origem dentro de outro "Para cada" ou de outra lista: erro
    `generation-nested-loop` (não gerado na v1).
- `zip.ts`: sem compressão, data fixa 1980-01-01, flag UTF-8, modo 0644, sem pasta raiz (D26).
  `utf8()` próprio porque o núcleo não tem `TextEncoder` nos tipos.
- `project.ts`: formato **5**, campo opcional `generation: { target, options }`.
- `index.ts` também exporta `NameRegistry`.

### Cenários (`fixtures/scenarios/index.ts`)

- `resumoScenario()`: principal fictícia `synthetic/resumo-financeiro.yaml` sobre a secundária
  fictícia `synthetic/core-bancario.yaml` (client credentials). `resumirContas`: contas do
  consentimento → "Para cada" conta → saldos e, com condição `tipo == CORRENTE`, limites →
  lista da saída. `listarLancamentosDaConta`: lista grande repassada item a item (caso de
  streaming). `verificarSaude`: sem fluxo (501). Colisões de nome (`TipoConta`, `Lancamento`,
  `LancamentoNatureza`) testam o prefixo do D22.
- `accountsScenario()`: cenário A do D40, Accounts 2.5.1 (de `pnpm fixtures`) sobre o Core
  Bancário: `accountsGetAccounts` (lista item a item sem "Para cada", contexto com
  `token.scope.consentId`, `request.uri`, `now`, header `x-fapi-interaction-id`) e
  `accountsGetAccountsAccountIdBalances`.
- Testes do plano: `packages/core/test/generation.test.ts`.

### Pacote Java (`packages/java-quarkus/src/`)

- `index.ts`: `javaQuarkusFactory` (id `java-quarkus`); clients, endpoints, services e mappers
  ainda são `nothing`.
- `options.ts`: `groupId` (`com.example`), `artifactId` (codeName da principal), `basePackage`
  (`com.example.<codeName sem hífen>`), `layout` (`layer` | `feature`), `includeInitialFiles`
  (true), `observability` (`opentelemetry` | `none`); problemas viram erro `java-option-invalid`.
- `java.ts`: identificadores, palavras reservadas (inclui `var`, `record`, `sealed`,
  `permits`, `when`, `_`), literais, Javadoc, `JavaFile` (imports com fallback para nome completo
  em colisão; método `reserveName`, porque um método chamado `declare` quebra o type stripping do
  Node), `javaSource` → `src/generated/java/<pacote>/<Classe>.java`.
- `context.ts`: `JavaContext` com grupos, pacotes, DTOs de cada API (`DtoInfo`: `form`,
  `properties` na ordem do construtor, `parent`, `unions`, `sealed`), clients (`ClientInfo`),
  `javaType(api, ref, file, param)` e `warnOnce`.
- `constraints.ts` (Bean Validation), `models.ts` (DTOs), `shared.ts` (infraestrutura),
  `errors.ts` (`ErrorResponses`), `project.ts` (pom, config, README, Dockerfile, projeto).
- `scripts/generate-scenario.ts <resumo|accounts> <pasta>` grava o projeto gerado.

## Decisões tomadas na implementação (a registrar em decisions.md)

Nomes e pacotes (D21, D22):

- Records, classes e interfaces levam o sufixo `DTO`; enums não (ganham `Enum` se colidirem
  com um tipo usado no código gerado, como `Response`, `List`, `Path`).
- Colisão de nome simples entre APIs: só as classes das secundárias ganham o prefixo
  `PascalCase(codeName)` (`CoreBancarioTipoConta`).
- Por camada: `api`, `service` (services e hooks), `mapper`, `dto.server`,
  `dto.clients.<api>`, `client.<api>`, `shared`. Por funcionalidade: um pacote por grupo
  (resource, service, hooks, mapper); DTO da principal em `<grupo>.dto` quando só esse grupo o
  alcança pela spec, senão `shared.dto`; DTOs de secundária em `client.<api>.dto`.
- Por grupo: `<Grupo>Resource`, `<Grupo>Service`, `<Grupo>Hooks`, `Default<Grupo>Hooks`,
  `<Grupo>Mapper`. Por client: `<Api>Client`, `<Api>Errors`, `<Api>Auth`, `<Api>TokenProvider`,
  `Default<Api>TokenProvider`.

Tipos e DTOs (D18, D24, D36, D42):

- `number` sem formato → `BigDecimal`; `float` → `Float`; `double` → `Double`.
- Em parâmetros de path, query e header, `date-time` fica `String` (o conversor do JAX-RS não
  aceita o `Z`); `date` fica `LocalDate`; `uuid` fica `UUID`.
- Enums: valor no tipo base, `@JsonValue value()`, `@JsonCreator fromValue` que lança para valor
  desconhecido, `fromString` (usado pelo JAX-RS em enums) e `toString` com o valor.
- Uniões: interface `sealed` só se todas as variantes estão no mesmo pacote; variante que não é
  objeto → o campo vira `Object`, com aviso; variante classe fica `non-sealed`; com
  `discriminator`, `Id.NAME` + `EXISTING_PROPERTY`; sem, `DEDUCTION`.
- Classe com herança: campos `private final` com `@JsonProperty`, construtor `@JsonCreator` com
  todas as propriedades (herdadas primeiro) chamando `super`, acessores no estilo record
  (`nome()`), para os mappers tratarem record e classe do mesmo jeito.
- DTOs de secundária têm `@JsonIgnoreProperties(ignoreUnknown = true)` (projeção).
- `additionalProperties` tipado junto de propriedades: ignorado, com nota.
- `pattern` sem `^…$` vira `(?s).*(?:pattern).*` (o `@Pattern` casa a string inteira);
  construções só do JavaScript (`[^]`, `\u{…}`, nome de grupo com `_`) e regex inválida são
  ignoradas com aviso. Limites exclusivos de inteiro viram ±1. `@Valid` em campos com DTOs.
  Restrições de itens de listas simples viram anotações de tipo (`List<@Size(max = 3) String>`).
  `required` com `nullable: true` não ganha `@NotNull`.
- `quarkus.jackson.serialization-inclusion=non-null`: no OpenAPI 3.0, `null` só vale com
  `nullable: true`.

Erros (D23, D42):

- `ApiException(status, code, title, detail)`; `ApiException.of(status, detail, cause)` tira
  código e título do status. Erro de secundária chega ao cliente com detalhe genérico ("Falha
  ao chamar um serviço do qual esta API depende.") para não vazar nomes internos; o detalhe
  vai para o log.
- `ErrorResponses` (`@DefaultBean`, substituível por um bean que a estenda) monta o
  `errorType` preenchendo campos com nomes de código, título, detalhe/mensagem e data/hora;
  sem tipo reconhecível, `{"code", "message"}` com aviso.
- Tradução (a gerar em `<Api>Errors`, um `ResponseExceptionMapper<ApiException>` com
  `handles(status >= 400)`): status exato → faixa → `default` → 500. Timeout: regra `timeout`,
  senão `default`, senão 504. Resposta ilegível ou inválida (inclusive enum desconhecido): regra
  `default`, senão 500. `Calls.run(supplier, <Api>Errors::failure)` traduz o resto.

Configuração (D4, D12, D14, D37):

- `quarkus.rest.path` = path do primeiro servidor da principal.
- Clients: `quarkus.rest-client.<codeName>.url|connect-timeout|read-timeout`; sem endereço,
  `${<API>_URL}`. Segredos como `${VAR}` sem padrão (falha ao usar, não no build).
  apiKey/basic/bearer em `scaffbuilder.clients.<codeName>.api-key|username|password|token`
  (o filtro lê com `ConfigProvider`); client credentials em `quarkus.oidc-client.<codeName>.*`
  com `discovery-enabled=false`, `token-path` absoluto, `auth-server-url` = origem da URL de
  token; mTLS em `quarkus.tls.<codeName>.key-store.p12.*`.
- Principal com OIDC: `quarkus.oidc.auth-server-url` (o `openIdConnectUrl` sem
  `/.well-known/openid-configuration`), `application-type=service`,
  `roles.role-claim-path=scope`. OAuth2 sem OIDC: `${OIDC_AUTH_SERVER_URL}` com aviso.
- OpenTelemetry desligado em `%dev` e `%test`.
- `pom.xml` segue o `quarkus create app` do 3.40.2 (compiler 3.15.0, surefire 3.5.6,
  `quarkus-junit`), mais `build-helper-maven-plugin` 3.9.0 para `src/generated/java` e
  `src/generated/resources`, e `-XX:+UseCompactObjectHeaders` no surefire e no Dockerfile.
  Sem Maven Wrapper por enquanto (o zip ainda não marca arquivos executáveis).
- Projeto de referência do Quarkus: `quarkus create app com.example:referencia
  --platform-bom=io.quarkus.platform:quarkus-bom:3.40.2 --java=25
  --extensions=rest-jackson,rest-client-jackson,hibernate-validator,smallrye-context-propagation,oidc,oidc-client,rest-client-oidc-filter,rest-client-oidc-token-propagation,opentelemetry
  --no-code -B`.

Execução (D4, D6, D9, D16), com a infraestrutura já escrita em `shared.ts`:

- `Tasks`: virtual threads com `ThreadContext.contextualCallable` (o contexto CDI e de
  segurança vai junto); `join()` segue a ordem de término e cancela o resto na primeira falha.
- `Parallel.map(items, limit, f)`: pega a permissão do semáforo **antes** de criar a tarefa,
  para só existirem `limit` tarefas por vez (memória, D29); mantém a ordem.
- Dentro de um "Para cada", as chamadas da mesma etapa rodam em sequência (o paralelismo vem
  dos itens, e assim o limite de concorrência vale de verdade). Fora dele, unidades da mesma
  etapa rodam em paralelo com `Tasks`, com as variáveis declaradas antes do `try` e atribuídas
  uma vez (continuam efetivamente finais para os lambdas seguintes).
- `RequestContext(requestUri, now, scopes)` montado no resource por `RequestContexts.create(
  uriInfo, Map<parâmetro, base do escopo>)` a partir dos papéis do `SecurityIdentity`
  (`consent:urn:x` → `scope("consentId")`).
- `Scopes.require(String[]... alternativas)`: OU entre alternativas, E dentro; `consent:*`
  aceita qualquer valor.
- `OutputValidator.check` só em dev/test (D36); `ResponseValidator` só se alguma secundária
  tiver a validação ligada.

## Desenho das partes que faltam (passo 5)

Clients (`clients.ts`, uma classe por secundária em `client.<api>`):

- Interface `@RegisterRestClient(configKey = "<codeName>")` com `@RegisterProvider(<Api>Errors)`
  e, conforme a autenticação: `@RegisterProvider(<Api>Auth)` (apiKey, basic, bearer, custom),
  `@OidcClientFilter("<codeName>")` (client credentials,
  `io.quarkus.oidc.client.filter.OidcClientFilter`), `@AccessToken` (repasse; conferir o
  pacote na compilação: `io.quarkus.oidc.token.propagation.common.AccessToken` nas versões
  novas). Sem `@Path` na classe; um método por operação usada com `@GET`/`@POST`…,
  `@Path("/caminho/{param}")`, `@Produces`/`@Consumes(APPLICATION_JSON)`, parâmetros
  `@PathParam`/`@QueryParam`/`@HeaderParam` e o corpo. Retorno: o DTO da resposta de sucesso
  (ou `void`).
- Não repetir como parâmetro o header `Authorization` (nem o header da apiKey) quando a
  autenticação configurada já o envia.
- `<Api>Auth`: `ClientRequestFilter` com `@Priority(Priorities.AUTHENTICATION)`, valores lidos
  com `ConfigProvider` (funciona sem CDI). `custom`: interface `<Api>TokenProvider { String
  token(); }` e `Default<Api>TokenProvider` `@DefaultBean` que lança "TODO: implemente em
  src/main (D14)"; o filtro busca o bean com `CDI.current()`.
- `<Api>Errors`: `toThrowable` registra no log (API, status) e devolve
  `ApiException.of(statusFor(status), detalhe genérico, null)`; `statusFor` gerado da tabela;
  `failure(RuntimeException)` usa `Calls.isTimeout`.

Resources (`endpoints.ts`, um por grupo):

- `@Path("/")` na classe, `@RunOnVirtualThread` na classe, `@Inject <Grupo>Service`,
  `RequestContexts` e, com OIDC, `Scopes`. Cada método com o verbo, `@Path("caminho")` (sem a
  barra inicial), `@Produces`, parâmetros com as anotações de validação (D36) e `@Context
  UriInfo uriInfo`; corpo com `@Valid` (e `@NotNull` se obrigatório). Com segurança OIDC:
  `@Authenticated` e `scopes.require(...)` antes de chamar o service. Retorna
  `RestResponse<Corpo>` (ou `RestResponse<Void>`).

Services (`services.ts`, um por grupo):

- Endpoint sem fluxo: delega ao hook `<operacao>(context, parâmetros…)`, cujo padrão lança
  `ApiException.notImplemented` (501, D11). O dev implementa sobrescrevendo o hook em
  `src/main`, sem tocar no código gerado.
- Endpoint com fluxo: comentário por etapa; chamada = `call(INFO, <Api>Errors::failure, () ->
  client.op(parâmetros…))`, onde o helper privado `call` executa `hooks.beforeCall(info)`,
  `Calls.run` e `hooks.afterCall(info, resposta)`; `CallInfo` em constantes estáticas. Com
  validação de respostas ligada, envolve com `responseValidator.check(...)`.
- Parâmetros das chamadas ficam inline no service (quase sempre um acesso a campo); corpos de
  requisição e a resposta são montados pelo mapper.
- Condição: `Guards.equalTo/in/isTrue/isFalse/exists` (`notEquals` = `!equalTo`, `notExists`
  = `!exists`); chamada condicional = `cond ? call(...) : null`. Enum comparado com a
  constante (`CoreBancarioTipoConta.CORRENTE`).
- "Para cada" com chamadas: `List<<Grupo>Mapper.<Operacao>Loop1> loop1 =
  parallel.map(Nulls.list(<lista>), <limite>, item -> { …chamadas…; return new
  <Grupo>Mapper.<Operacao>Loop1(item, call2, call3); });` (record público aninhado no mapper).
- Fim: `body = mapper.<operacao>(fontes usadas…)`, `body = hooks.<operacao>(context, body)`,
  `outputValidator.check(body)`, `RestResponse.ResponseBuilder.ok(body)` (`.status(n)` se o
  2xx não for 200) com `.header(...)` para cada header de resposta ligado (convertido para
  `String`).
- Streaming (D30) ainda não é gerado: a lista é montada em memória e a geração dá uma nota.

Hooks (no pacote do service): interface `<Grupo>Hooks` com `default void beforeCall(CallInfo)`,
`default <T> T afterCall(CallInfo, T)`, por operação com fluxo `default <Corpo>
<operacao>(RequestContext, <Corpo> response)` e por operação sem fluxo o método que lança 501;
`Default<Grupo>Hooks` vazio com `@ApplicationScoped @DefaultBean`.

Mappers (`mappers.ts`, um por grupo) e expressões (módulo compartilhado com o service):

- Origem: `input` → variável do parâmetro (nome Java deduplicado contra `context`, `body`,
  `item`, `e`, `v`, `callN`, `loopN`) ou `body` + acessos; `context` → `context.requestUri()`,
  `context.now()`, `context.scope("x")`; chamada → `callN` (ou `e.callN()` dentro de um "Para
  cada" com chamadas) + acessos. Acessos sempre seguros: `Nulls.get(x, v -> v.campo())`;
  variante de união: `Nulls.as(x, VarianteDTO.class)`; `{}` de mapa e header de resposta de
  secundária: `null` com TODO e aviso.
- Pilha de escopos para listas: cada lista pareada (pairing) abre um quadro {nó, campo da lista,
  variável do item}; um campo de origem dentro da lista começa da variável do item.
- Destino: campo ligado → expressão convertida; objeto com algum descendente ligado →
  `new XDTO(arg, …)` na ordem do construtor, `null` (com `/* TODO */` se obrigatório) nos
  demais; lista pareada sem "Para cada" →
  `Nulls.list(origem).stream().map(item -> …).toList()`; com "Para cada" que tem chamadas →
  `loop1.stream().map(e -> …)` com `e.item()`; lista de valores simples usa o caminho
  `lista[]`; união → monta a variante que tem campos ligados (a primeira, com aviso se houver
  mais de uma).
- Conversões automáticas só quando não perdem nada: mesmo tipo; alargamento numérico;
  qualquer valor → `String` (`UtcDateTime.format` para `LocalDateTime`, `value()` para enum,
  `toString()` para `UUID` e números); `LocalDateTime` → `LocalDate`; enum → enum de outra API
  quando todos os valores de origem existem no destino (`Destino.fromValue(origem.value())`).
  O resto (texto → número, data ou enum; enums com valores diferentes, que pedem a tabela do
  D42) sai `null /* TODO: conversão */` com aviso, até existirem as transformações (D10).
- Objeto inteiro entre APIs diferentes: método privado de conversão estrutural casando as
  propriedades pelo nome no JSON, recursivo; o que não casar fica `null`.

## Próximos passos, em ordem

1. Pôr `packages/java-quarkus` (src e test) no `typecheck` da raiz; conferir `pnpm test`.
2. Testes do pacote Java: snapshots do projeto gerado dos dois cenários
   (`toMatchFileSnapshot`, como no corpus do núcleo), determinismo e casos de nomes (colisão
   com prefixo, enum com nome de tipo Java, palavras reservadas, pattern ignorado).
3. Escrever `clients.ts`, `endpoints.ts`, `services.ts`, `mappers.ts` (e um `expressions.ts`
   comum) conforme o desenho acima; trocar os `nothing` do `index.ts`.
4. Compilar os dois cenários com `node scripts/generate-scenario.ts <cenário> <pasta>` e
   `mvn -q -B compile` (depois `mvn -q -B package -DskipTests`, que roda o build do Quarkus e
   pega erros de CDI e de config). Avaliar um job de CI que faça isso com cache do `~/.m2`.
5. Tela: painel "Gerar código" no cabeçalho com as opções (groupId, artifactId, pacote,
   camada/funcionalidade com a árvore de pacotes dos dois jeitos, arquivos iniciais,
   OpenTelemetry), a lista de erros e avisos do plano e da geração, a lista de arquivos e
   "Baixar zip". Guardar `generation` no estado do projeto (store novo persistido) e incluir no
   exportar/abrir projeto.
6. Docs: mover as decisões acima para `docs/decisions.md` (D2, D4, D16, D18, D21–D24, D36 e
   uma decisão nova sobre o plano de geração), atualizar o README.
7. Ainda fora desta etapa (registrar em "Adiado" ou fazer depois): streaming (D30), JWS (D15),
   MapStruct (D17), reaproveitamento de DTO (D19), repasse do `x-fapi-interaction-id` nos
   spans e nas chamadas (D37), Maven Wrapper no zip, tabela de erro de validação da entrada no
   envelope da spec (hoje o Quarkus responde 400 no formato dele).
