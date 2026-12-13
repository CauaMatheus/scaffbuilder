# accounts

Serviço Java 25 + Quarkus 3.40.2 gerado pelo scaffbuilder a partir de
**API Accounts - Open Finance Brasil**, chamando **Core Bancário - API interna fictícia**.

## Como o código está dividido

- `src/generated` pertence ao scaffbuilder: é apagada e recriada a cada geração. Antes de
  extrair um zip novo, apague `src/generated`; extrair por cima deixaria classes antigas.
- `src/main` é seu: depois da primeira geração, o zip não escreve mais nela.
- Regras que o mapeamento não expressa entram pelos hooks: crie em `src/main` um bean que
  implemente a interface `*Hooks` do grupo e sobrescreva só os métodos que precisar.
- A configuração gerada está em `src/generated/resources/META-INF/microprofile-config.properties`.
  Qualquer chave definida no `application.properties` tem prioridade sobre ela.
- `src/generated/scaffbuilder.json` é o projeto do scaffbuilder que gerou este código; abra-o
  no scaffbuilder para mudar os mapeamentos e gerar de novo.

## O que falta implementar

- `AccountsHooks`: `accountsGetAccountsAccountId`, `accountsGetAccountsAccountIdTransactions`, `accountsGetAccountsAccountIdTransactionsCurrent`, `accountsGetAccountsAccountIdOverdraftLimits`, `accountsGetAccountsAccountIdReservedBalances` não têm fluxo e respondem 501 até serem implementados no hook.

## Variáveis de ambiente

Os segredos nunca ficam no projeto; o serviço lê estas variáveis:

- `CORE_BANCARIO_CLIENT_ID`: Core Bancário - API interna fictícia: segredo da autenticação
- `CORE_BANCARIO_CLIENT_SECRET`: Core Bancário - API interna fictícia: segredo da autenticação

## Rodando

```bash
mvn quarkus:dev
```

Para produção, a JVM deve rodar com `-XX:+UseCompactObjectHeaders`, que reduz o cabeçalho de
cada objeto (já configurado no `src/main/docker/Dockerfile.jvm`). Imagem nativa:
`mvn package -Dnative`.
