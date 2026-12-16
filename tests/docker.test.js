import test from "node:test";
import assert from "node:assert/strict";
import { estimarImagem, planoDeCache, gerarDockerfile, gerarCompose, FERRAMENTAS_BUILD_MB } from "../src/docker.js";

test("multi-stage remove as ferramentas de compilação da imagem final", () => {
  const com = estimarImagem({ runtime: "node", dependenciasMb: 60, codigoMb: 5, multiStage: true });
  const sem = estimarImagem({ runtime: "node", dependenciasMb: 60, codigoMb: 5, multiStage: false });
  assert.equal(sem.totalMb - com.totalMb, FERRAMENTAS_BUILD_MB);
  assert.equal(com.economiaMb, FERRAMENTAS_BUILD_MB);
  assert.ok(com.economiaPercentual > 0);
});

test("estimativa soma base, dependências e código", () => {
  const r = estimarImagem({ runtime: "python", dependenciasMb: 30, codigoMb: 2, multiStage: true });
  assert.equal(r.totalMb, 45 + 30 + 2);
  assert.equal(r.partes.length, 4);
});

test("runtime desconhecido e tamanhos negativos são recusados", () => {
  assert.throws(() => estimarImagem({ runtime: "ruby" }));
  assert.throws(() => estimarImagem({ dependenciasMb: -1 }));
  assert.throws(() => estimarImagem({ codigoMb: Number.NaN }));
});

test("mudar só o código reaproveita base e dependências", () => {
  const plano = planoDeCache("codigo");
  assert.deepEqual(plano.map((c) => c.estado), ["reaproveitada", "reaproveitada", "reconstruída", "reconstruída"]);
});

test("mudar as dependências reconstrói do manifesto em diante", () => {
  const plano = planoDeCache("dependencias");
  assert.deepEqual(plano.map((c) => c.estado), ["reaproveitada", "reconstruída", "reconstruída", "reconstruída"]);
});

test("mudar a base reconstrói todas as camadas", () => {
  assert.ok(planoDeCache("base").every((c) => c.estado === "reconstruída"));
  assert.throws(() => planoDeCache("rede"));
});

test("Dockerfile gerado é multi-stage e roda sem privilégios", () => {
  for (const runtime of ["node", "python", "dotnet"]) {
    const texto = gerarDockerfile(runtime);
    assert.match(texto, /AS build/);
    assert.match(texto, /COPY --from=build/);
    assert.match(texto, /^USER /m);
    assert.doesNotMatch(texto, /latest/);
  }
  assert.throws(() => gerarDockerfile("go"));
});

test("manifesto de dependências é copiado antes do código", () => {
  const texto = gerarDockerfile("node");
  assert.ok(texto.indexOf("COPY package*.json") < texto.indexOf("COPY . ."));
});

test("compose com banco espera o banco ficar saudável", () => {
  const texto = gerarCompose({ servico: "api", porta: 3000, comBanco: true });
  assert.match(texto, /condition: service_healthy/);
  assert.match(texto, /pg_isready/);
  assert.match(texto, /\$\{POSTGRES_PASSWORD\}/);
  assert.doesNotMatch(texto, /password: [a-z0-9]/i);
});

test("compose sem banco não declara serviço de banco", () => {
  const texto = gerarCompose({ servico: "web", porta: 8080, comBanco: false });
  assert.doesNotMatch(texto, /postgres/);
  assert.match(texto, /"8080:8080"/);
});

test("compose recusa nome de serviço e porta inválidos", () => {
  assert.throws(() => gerarCompose({ servico: "API Maiúscula" }));
  assert.throws(() => gerarCompose({ porta: 0 }));
  assert.throws(() => gerarCompose({ porta: 70000 }));
});
