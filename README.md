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
  modelo neutro usado pelo canvas e pelas Factories, com diagnósticos em português.

O canvas, o mapeamento e a geração de código ainda não existem.

## Desenvolvimento

Requer Node 24 e pnpm.

```bash
pnpm install
pnpm fixtures   # baixa as specs do Open Finance usadas nos testes
pnpm test
pnpm typecheck
```

As specs do Open Finance Brasil não ficam no repositório, porque os repositórios de origem não
declaram licença. O `pnpm fixtures` as baixa do commit fixado em
`fixtures/openapi/open-finance-brasil/manifest.json` e confere o sha256 de cada arquivo.

## Licença

[Apache-2.0](LICENSE)
