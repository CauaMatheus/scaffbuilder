# scaffbuilder

Uma tela com React Flow onde você arrasta specs OpenAPI 3.0, escolhe qual API o serviço vai
expor (a principal) e quais ele vai chamar (as secundárias), mapeia campos entre elas e gera
um projeto Java 25 + Quarkus com resources, services, DTOs, mappers e clients.

O código gerado é determinístico e regenerável, e a geração passa por Factories definidas como
interfaces, para que outros alvos (linguagens e frameworks) possam ser adicionados sem mexer no
núcleo. As decisões de design, com o motivo de cada uma, estão em
[docs/decisions.md](docs/decisions.md).

## Estado atual

- `packages/core`: lê uma spec OpenAPI 3.0.x (YAML ou JSON), resolve `$ref` internos e monta o
  modelo neutro usado pelo canvas e pelas Factories, com diagnósticos em português. Também tem o
  modelo de mapeamento: o arquivo de projeto versionado, as operações sobre cada fluxo, a
  validação (campos que não existem, obrigatórios sem origem, conversões pendentes, ciclos) e a
  troca de uma spec por outra versão sem perder os mapeamentos. Para gerar código, monta um plano
  que não depende da linguagem e o entrega às Factories de cada alvo; o zip sai igual byte a
  byte para a mesma entrada.
- `packages/java-quarkus`: o alvo Java 25 + Quarkus 3.40. Gera DTOs (records, enums, uniões,
  Bean Validation), clients das secundárias com autenticação e tradução de erros, resources,
  services com as chamadas por etapa, "Para cada" em paralelo com limite e condições, mappers,
  hooks para regras próprias, a configuração e, na primeira geração, `pom.xml`, README e
  Dockerfile.
- `apps/web`: a tela. Você arrasta specs (ou usa "Adicionar specs"), escolhe a API principal e
  abre um endpoint dela. O canvas mostra a entrada e a saída do endpoint e um nó de contexto
  (URI, data/hora, parâmetros de escopo do token); operações das APIs secundárias são arrastadas
  da barra lateral, e os campos são ligados uns aos outros. As ligações mostram se os tipos são
  compatíveis, se precisam de conversão ou se são objetos inteiros, e cada chamada mostra em que
  etapa roda. Uma lista pode virar um "Para cada", cujas chamadas rodam uma vez por item e cujo
  resultado monta uma lista da saída; uma chamada pode ter uma condição (campo, operador e valor);
  e as listas da saída mostram se podem usar streaming. Um painel lista os problemas do endpoint, e a barra lateral marca os endpoints com
  erros ou avisos. "Nova versão" troca uma spec por outra versão, mostrando antes o que muda. O
  projeto é salvo no navegador e pode ser exportado e aberto como `.scaffbuilder.json`.
  Cada API secundária tem um painel de configurações: nome no código, endereço, autenticação
  (sugerida a partir da spec; segredos ficam em variáveis de ambiente), timeout, limite de
  concorrência, campos dos DTOs, validação das respostas e tradução de erros.
  "Gerar código" mostra as opções do projeto (pacotes por camada ou por funcionalidade, com a
  árvore de cada um), os problemas que impedem ou afetam a geração e baixa o zip.

Ainda não existem: o canvas único (só o canvas por endpoint), as transformações (conversões que
perdem dado saem como TODO), o streaming no código gerado (a lista é montada em memória),
MapStruct e o reaproveitamento de DTOs.

## Desenvolvimento

Requer Node 24 e pnpm.

```bash
pnpm install
pnpm fixtures   # baixa as specs do Open Finance usadas nos testes
pnpm test
pnpm typecheck
pnpm dev        # abre a tela em http://localhost:5173
pnpm check:java # gera os projetos Java dos cenários de referência, roda o build do Maven e compara a documentação OpenAPI gerada com a spec
```

O `pnpm check:java` precisa de Java 25 e Maven. Para olhar um projeto gerado:
`node scripts/generate-scenario.ts <resumo|accounts|casos> <pasta>`.

As specs do Open Finance Brasil não ficam no repositório, porque os repositórios de origem não
declaram licença. O `pnpm fixtures` as baixa do commit fixado em
`fixtures/openapi/open-finance-brasil/manifest.json` e confere o sha256 de cada arquivo.

## Licença

[Apache-2.0](LICENSE)
