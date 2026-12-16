// Lógica pura do laboratório de Docker: estimativa de tamanho, plano de
// cache de camadas e geração de Dockerfile e docker-compose de exemplo.
// Os tamanhos são valores ilustrativos para estudo, não medições reais.

export const BASES = {
  node: { imagem: "node:22-alpine", baseMb: 55, rotulo: "Node.js 22 (Alpine)" },
  python: { imagem: "python:3.12-slim", baseMb: 45, rotulo: "Python 3.12 (slim)" },
  dotnet: { imagem: "mcr.microsoft.com/dotnet/aspnet:8.0-alpine", baseMb: 40, rotulo: "ASP.NET Core 8 (Alpine)" },
};

// Ferramentas de compilação que ficam na imagem final sem multi-stage.
export const FERRAMENTAS_BUILD_MB = 180;

function conferir(condicao, mensagem) {
  if (!condicao) throw new Error(mensagem);
}

export function estimarImagem({ runtime = "node", dependenciasMb = 60, codigoMb = 5, multiStage = true } = {}) {
  const base = BASES[runtime];
  conferir(base, "Runtime desconhecido: " + runtime);
  conferir(Number.isFinite(dependenciasMb) && dependenciasMb >= 0, "Dependências devem ser um número maior ou igual a zero.");
  conferir(Number.isFinite(codigoMb) && codigoMb >= 0, "Código deve ser um número maior ou igual a zero.");
  const ferramentasMb = multiStage ? 0 : FERRAMENTAS_BUILD_MB;
  const totalMb = base.baseMb + dependenciasMb + codigoMb + ferramentasMb;
  const semMultiStageMb = base.baseMb + dependenciasMb + codigoMb + FERRAMENTAS_BUILD_MB;
  return {
    runtime, imagemBase: base.imagem, multiStage,
    partes: [
      { nome: "Imagem base", mb: base.baseMb },
      { nome: "Dependências", mb: dependenciasMb },
      { nome: "Código da aplicação", mb: codigoMb },
      { nome: "Ferramentas de compilação", mb: ferramentasMb },
    ],
    totalMb,
    economiaMb: semMultiStageMb - totalMb,
    economiaPercentual: semMultiStageMb === 0 ? 0 : Math.round(((semMultiStageMb - totalMb) / semMultiStageMb) * 100),
  };
}

export const CAMADAS = [
  { id: "base", nome: "Imagem base", detalhe: "FROM com a imagem oficial fixada por versão" },
  { id: "dependencias", nome: "Dependências", detalhe: "Manifesto copiado antes do código e instalação com cache" },
  { id: "codigo", nome: "Código da aplicação", detalhe: "COPY do código-fonte, a camada que muda com mais frequência" },
  { id: "configuracao", nome: "Configuração final", detalhe: "Usuário sem privilégios, porta exposta e comando de início" },
];

// Quando uma camada muda, ela e todas as seguintes são reconstruídas.
export function planoDeCache(alterado = "codigo") {
  const indice = CAMADAS.findIndex((c) => c.id === alterado);
  conferir(indice >= 0, "Camada desconhecida: " + alterado);
  return CAMADAS.map((camada, i) => ({ ...camada, estado: i < indice ? "reaproveitada" : "reconstruída" }));
}

const DOCKERFILES = {
  node: `# Etapa de compilação
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

# Etapa final, sem ferramentas de compilação
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]`,
  python: `# Etapa de dependências
FROM python:3.12-slim AS build
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

# Etapa final, sem ferramentas de compilação
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1
WORKDIR /app
COPY --from=build /install /usr/local
COPY . .
RUN useradd --create-home app
USER app
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]`,
  dotnet: `# Etapa de compilação
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY *.csproj ./
RUN dotnet restore
COPY . .
RUN dotnet publish -c Release -o /app/publish

# Etapa final, somente o runtime
FROM mcr.microsoft.com/dotnet/aspnet:8.0-alpine
WORKDIR /app
COPY --from=build /app/publish ./
USER app
EXPOSE 8080
ENTRYPOINT ["dotnet", "Aplicacao.dll"]`,
};

export function gerarDockerfile(runtime = "node") {
  conferir(DOCKERFILES[runtime], "Runtime desconhecido: " + runtime);
  return DOCKERFILES[runtime];
}

export function gerarCompose({ servico = "api", porta = 3000, comBanco = true } = {}) {
  conferir(/^[a-z][a-z0-9-]*$/.test(servico), "Nome de serviço inválido: use letras minúsculas, números e hífen.");
  conferir(Number.isInteger(porta) && porta >= 1 && porta <= 65535, "Porta deve ser um inteiro entre 1 e 65535.");
  const linhas = [
    "services:",
    `  ${servico}:`,
    "    build: .",
    `    ports: ["${porta}:${porta}"]`,
    "    environment:",
    "      # Valores reais ficam fora do repositório, em arquivo .env local.",
    comBanco ? "      DATABASE_URL: postgres://app:${POSTGRES_PASSWORD}@db:5432/app" : "      NODE_ENV: production",
    "    restart: unless-stopped",
    "    healthcheck:",
    `      test: ["CMD", "wget", "-qO-", "http://localhost:${porta}/health"]`,
    "      interval: 30s",
    "      timeout: 5s",
    "      retries: 3",
  ];
  if (comBanco) {
    linhas.push(
      "    depends_on:",
      "      db:",
      "        condition: service_healthy",
      "  db:",
      "    image: postgres:16-alpine",
      "    environment:",
      "      POSTGRES_USER: app",
      "      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}",
      "      POSTGRES_DB: app",
      "    volumes: [dados-db:/var/lib/postgresql/data]",
      "    healthcheck:",
      '      test: ["CMD-SHELL", "pg_isready -U app -d app"]',
      "      interval: 10s",
      "      timeout: 5s",
      "      retries: 5",
      "volumes:",
      "  dados-db:",
    );
  }
  return linhas.join("\n");
}
