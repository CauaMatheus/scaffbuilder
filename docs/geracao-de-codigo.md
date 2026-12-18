# Geração de código: estado e o que falta

Documento de trabalho da etapa "Geração de código". As decisões tomadas durante a
implementação já estão em [decisions.md](decisions.md) (D2, D3, D4, D11, D12, D14, D16–D19,
D21–D24, D30, D36, D37, D39, D40 e as novas D44 a D47). Este arquivo guarda só o mapa do
código, como verificar e o que ainda falta.

Última atualização: 2026-12-18.

## Estado

A geração funciona de ponta a ponta para o alvo Java 25 + Quarkus 3.40:

- os cenários de referência (`fixtures/scenarios/index.ts`: Resumo financeiro, Accounts 2.5.1 e
  casos difíceis) geram projetos que passam no `mvn package` (`pnpm check:java`, também no CI);
- o serviço gerado do Resumo rodou contra um Core Bancário simulado: "Para cada" com condição,
  datas convertidas para UTC, header repassado, tradução de 404, 501 para endpoint sem fluxo e
  400 para entrada inválida;
- a tela tem o painel "Gerar código" com opções, problemas, lista de arquivos e download;
- o serviço gerado publica em `/q/openapi` uma documentação montada das anotações e equivalente
  à spec da principal (D47); o `check:java` compara as duas nos quatro cenários;
- listas da resposta que vêm item a item de uma secundária saem com streaming (D30): 300 mil
  itens passam com heap de 48 MB, onde a lista em memória estoura;
- transformações (D10) e tabela de valores de enum (D42) no núcleo, na geração e na tela: as
  funções do catálogo rodaram no cenário Casos difíceis;
- a ligação converte sozinha entre tipos diferentes (D45), inclusive lendo números, datas e
  enums de texto; um valor que não serve vira erro de quem mandou o dado.
- o código gerado e o fonte do scaffbuilder estão em inglês; a tela, os problemas e os
  documentos continuam em português, e o texto das specs sai como veio (D50).
- o código gerado não usa nada deprecated, e o `check:java` falha se usar (D51); enums cujos
  valores já são nomes de constante saem como enums simples (D18).
- os pacotes gerados são divididos por papel: o `shared` em subpacotes (D52), os DTOs da
  principal e das secundárias por recurso, com os enums em `enums/`, e os hooks em `hook/`
  (D48, D53).

## Mapa do código

- Núcleo: `packages/core/src/generation/` (`factory.ts` interfaces e `generateProject`,
  `plan.ts` plano neutro, `zip.ts`).
- Alvo Java: `packages/java-quarkus/src/`
  - `options.ts` opções e versões; `context.ts` nomes, pacotes, tipos e forma dos DTOs;
  - `java.ts` identificadores e `JavaFile` (imports); `constraints.ts` Bean Validation;
  - `models.ts` DTOs; `clients.ts` clients, autenticação e tradução de erros;
  - `operations.ts` assinaturas compartilhadas; `expressions.ts` origens, conversões e
    condições; `flows.ts` services, hooks e mappers; `endpoints.ts` resources e as partes da
    Factory que usam `flows.ts`;
  - `shared.ts` infraestrutura fixa, em subpacotes por papel (o de cada classe está em
    `context.ts`, D52); `errors.ts` envelope de erro; `project.ts` pom e config;
  - `openapi.ts` anotações da documentação (D47); `annotations.ts` escreve anotações aninhadas;
  - `transforms.ts` gera o código das transformações (D10), a partir da análise de
    `packages/core/src/transforms.ts`;
  - `streaming.ts` decide qual lista sai com streaming (D30); o código dela fica em `flows.ts`
    e o leitor e o escritor de JSON em `shared.ts` (`JsonStreams`).
- Comparação da documentação com a spec: `scripts/openapi-diff.ts` (usado pelo `check:java`) e
  `node scripts/compare-openapi.ts <spec.yaml> <openapi.yaml gerado>`.
- Tela: `apps/web/src/components/GenerationPanel.tsx` (carregado sob demanda),
  `apps/web/src/state/generation.ts`, `apps/web/src/generation/targets.ts`.
- Testes: `packages/core/test/generation.test.ts`, `packages/java-quarkus/test/` (snapshots em
  `__snapshots__/`).

## Como verificar

```bash
pnpm test
pnpm check:java
node scripts/generate-scenario.ts resumo /tmp/gerado/resumo --auth=none
```

`generate-scenario` aceita `--auth=<none|apiKey|apiKeyQuery|basic|bearer|clientCredentials|propagate|custom>`
e `--layout=feature`, e só apaga uma pasta que ele mesmo criou. Para rodar o serviço gerado:
`mvn package -DskipTests` na pasta e `java -jar target/quarkus-app/quarkus-run.jar` com
`-Dquarkus.rest-client.core-bancario.url=...` apontando para uma secundária simulada. Para ver
o documento OpenAPI sem subir o serviço: `mvn package -DskipTests
-Dquarkus.smallrye-openapi.store-schema-directory=target/openapi` grava `target/openapi/openapi.yaml`.

## O que falta

Da v1, em ordem sugerida:

1. Streaming (D30): pular os itens anteriores à página quando a principal pagina sobre uma
   secundária que devolve tudo, e mais de uma lista com streaming por endpoint.
2. Erro de validação da entrada no envelope da spec (hoje o Quarkus responde 400 no formato dele).
3. Repasse do `x-fapi-interaction-id` nas chamadas e nos spans (D37).
4. Segurança da principal com apiKey ou basic (hoje só OAuth2/OIDC é conferida, D12).
5. Lista das dependências do `pom.xml` que mudaram desde a geração anterior (D4).
6. MapStruct (D17), reaproveitamento de DTO (D19), "manter no DTO" (D31), JWS (D15), Maven
   Wrapper no zip, "Para cada" dentro de "Para cada", headers de resposta de secundárias.
7. Teste de carga (D33).
