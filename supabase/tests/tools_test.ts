import { strict as assert } from "node:assert";
import { Client } from "npm:@modelcontextprotocol/sdk@1.32.3/client/index.js";
import { InMemoryTransport } from "npm:@modelcontextprotocol/sdk@1.32.3/inMemory.js";
import { createServer } from "../functions/central-mcp/tools.ts";

const id = "00000000-0000-4000-8000-000000000001";
const atualizado_em = "2026-03-09T13:12:15.123456+00:00";

async function conectar(api: Parameters<typeof createServer>[0]) {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const server = createServer(api);
  const client = new Client({ name: "test", version: "1" });
  await server.connect(a);
  await client.connect(b);
  return client;
}

Deno.test("catálogo e anotações de permissões", async () => {
  const paths: string[] = [];
  const client = await conectar((path) => {
    paths.push(path.split("?")[0]);
    return Promise.resolve([]);
  });
  const { tools } = await client.listTools();
  assert.equal(tools.length, 4);
  for (const tool of tools) {
    assert.equal(
      tool.annotations?.readOnlyHint,
      ["consultar_catalogo", "listar_atividades"].includes(tool.name),
    );
    assert.equal(tool.annotations?.openWorldHint, false);
    assert.equal(tool.annotations?.destructiveHint, tool.name === "atualizar_atividade");
    assert.deepEqual(tool._meta?.securitySchemes, [{ type: "oauth2", scopes: [] }]);
  }
  const result = await client.callTool({ name: "consultar_catalogo", arguments: {} });
  assert.deepEqual(result.structuredContent, { areas: [], projetos: [], rotinas: [] });
  assert.deepEqual(paths, [
    "/rest/v1/dashboard_areas_web",
    "/rest/v1/dashboard_projetos_web",
    "/rest/v1/dashboard_rotinas_web",
  ]);
  await client.close();
});

Deno.test("filtros literais, prazos e paginação com uma linha extra", async () => {
  let url: URL | undefined;
  const client = await conectar((path) => {
    url = new URL(path, "https://example.org");
    return Promise.resolve([{ id }, { id: "extra" }]);
  });
  const result = await client.callTool({
    name: "listar_atividades",
    arguments: {
      inicio: 3,
      limite: 1,
      status: "pendente",
      area_codigo: "trabalho",
      agente: null,
      prazo_de: "2026-02-01",
      prazo_ate: "2026-02-28",
      palavra: "50%_&limit=1000",
    },
  });
  assert.equal(url?.pathname, "/rest/v1/dashboard_tarefas_web");
  const p = url!.searchParams;
  assert.deepEqual(p.getAll("limit"), ["2"]);
  assert.equal(p.get("offset"), "3");
  assert.equal(p.get("titulo"), "ilike.*50\\%\\_&limit=1000*");
  assert.equal(p.get("agente"), "is.null");
  assert.equal(p.get("status"), "eq.pendente");
  assert.equal(p.get("area_codigo"), "eq.trabalho");
  assert.deepEqual(p.getAll("prazo"), ["gte.2026-02-01", "lte.2026-02-28"]);
  assert.deepEqual(result.structuredContent, { atividades: [{ id }], proximo_inicio: 4 });
  await client.close();
});

Deno.test("criação, conclusão e atribuição preservam a versão e omitem campos ausentes", async () => {
  const calls: unknown[] = [];
  const client = await conectar((path, body) => {
    calls.push([path, body]);
    return Promise.resolve({ id, atualizado_em });
  });
  const dados = { titulo: "Ler", area_codigo: "estudos" };
  const alteracoes = { agente: "Dot", status: "concluida", prazo: null };
  const criar = await client.callTool({ name: "criar_atividade", arguments: dados });
  const editar = await client.callTool({
    name: "atualizar_atividade",
    arguments: { id, atualizado_em, alteracoes },
  });
  assert.deepEqual(criar.structuredContent, { atividade: { id, atualizado_em } });
  assert.deepEqual(editar.structuredContent, criar.structuredContent);
  const rpc = "/rest/v1/rpc/dashboard_salvar_tarefa";
  assert.deepEqual(calls, [
    [rpc, { p_dados: dados }],
    [rpc, { p_dados: alteracoes, p_id: id, p_versao: atualizado_em }],
  ]);
  await client.close();
});

Deno.test("argumentos inválidos não chegam à API e conflitos não expõem detalhes internos", async () => {
  let requests = 0;
  const client = await conectar(() => {
    requests++;
    return Promise.reject({ status: 409, message: "erro interno privado" });
  });
  const alteracoes = { status: "pendente" };
  const invalidos = [
    { name: "listar_atividades", arguments: { limite: 51 } },
    { name: "listar_atividades", arguments: { prazo_ate: "2026-02-30" } },
    { name: "listar_atividades", arguments: { prazo_de: "2026-03-01", prazo_ate: "2026-02-28" } },
    { name: "criar_atividade", arguments: { area_codigo: "estudos", titulo: "   " } },
    { name: "atualizar_atividade", arguments: { id, alteracoes } },
    { name: "atualizar_atividade", arguments: { id, atualizado_em, alteracoes: {} } },
    {
      name: "atualizar_atividade",
      arguments: { id, atualizado_em, alteracoes: { ...alteracoes, origem: "teste" } },
    },
  ];
  for (const req of invalidos) assert.equal((await client.callTool(req)).isError, true);
  assert.equal(requests, 0);
  const conflito = await client.callTool({
    name: "atualizar_atividade",
    arguments: { id, atualizado_em, alteracoes },
  });
  assert.equal(requests, 1);
  assert.equal(conflito.isError, true);
  assert.match(JSON.stringify(conflito), /Conflito/);
  assert.doesNotMatch(JSON.stringify(conflito), /privado/);
  await client.close();
});
