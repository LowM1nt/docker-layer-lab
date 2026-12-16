# Laboratório de Docker

Projeto pessoal de estudo sobre Docker: camadas de imagem, cache de
compilação, compilação em múltiplas etapas (multi-stage) e
docker-compose com verificação de saúde.

**Demonstração no navegador:** https://lowm1nt.github.io/docker-layer-lab/

## O que ele faz

- Estima o tamanho da imagem final a partir da imagem base, das
  dependências e do código, com e sem múltiplas etapas. Os tamanhos são
  valores ilustrativos para estudo, não medições reais.
- Mostra o plano de cache: quando uma camada muda, ela e todas as
  seguintes são reconstruídas. É por isso que o manifesto de
  dependências é copiado antes do código-fonte.
- Gera um Dockerfile em múltiplas etapas para Node.js, Python ou
  ASP.NET Core, com versão fixada, usuário sem privilégios e etapa
  final sem ferramentas de compilação.
- Gera um docker-compose com verificação de saúde (healthcheck) e
  espera pelo banco ficar saudável (`condition: service_healthy`).
  Nenhuma credencial real aparece nos exemplos: segredos entram por
  variável de ambiente, fora do repositório.

## Como rodar

Testes da lógica (somente Node.js, sem dependências):

```bash
npm test
```

Interface no navegador: abra `web/index.html` ou acesse a demonstração
publicada no GitHub Pages.

Exemplos prontos para adaptar:

- `examples/node/Dockerfile` e `examples/python/Dockerfile`
- `docker-compose.yml` na raiz, com aplicação e PostgreSQL

```bash
POSTGRES_PASSWORD=troque-esta-senha docker compose up --build
```

## Estrutura

- `src/docker.js`: lógica pura (estimativa, plano de cache, geradores)
- `tests/docker.test.js`: 11 testes com o executor nativo do Node.js
- `web/`: interface estática publicada no GitHub Pages, usando a mesma
  lógica de `src/docker.js`

## O que foi aprendido

- A ordem das instruções no Dockerfile decide o aproveitamento do
  cache: o que muda pouco vai primeiro.
- Múltiplas etapas separam o ambiente de compilação do ambiente de
  execução, e a imagem final fica menor e com menos superfície de
  ataque.
- `depends_on` sozinho só espera o contêiner iniciar. Para esperar o
  banco aceitar conexões, é preciso verificação de saúde combinada com
  `condition: service_healthy`.
- Rodar como usuário sem privilégios e fixar a versão da imagem base
  são cuidados simples que evitam surpresas em produção.
