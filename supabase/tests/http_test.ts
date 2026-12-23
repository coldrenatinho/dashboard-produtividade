import { strict as assert } from "node:assert";
import { createHandler } from "../functions/central-mcp/http.ts";

const base = "https://example.supabase.co";
const endpoint = base + "/functions/v1/central-mcp";
const metadata = endpoint + "/.well-known/oauth-protected-resource";
const headers = {
  authorization: "Bearer token-de-teste",
  accept: "application/json, text/event-stream",
  "content-type": "application/json",
};
const post = (message: unknown, extra = {}) =>
  new Request(endpoint, {
    method: "POST",
    headers: { ...headers, ...extra },
    body: JSON.stringify(message),
  });
const list = { jsonrpc: "2.0", id: 1, method: "tools/list" };

function fixture(authorized = true) {
  const calls: string[] = [];
  const handle = createHandler(base, "chave-publica", (url, init) => {
    const path = url.slice(base.length);
    calls.push(path);
    assert.ok(url.startsWith(base + "/"));
    assert.equal(init.redirect, "error");
    assert.equal(new Headers(init.headers).get("authorization"), headers.authorization);
    assert.equal(new Headers(init.headers).get("apikey"), "chave-publica");
    if (path === "/auth/v1/user") return Promise.resolve(Response.json({ id: "usuario" }));
    if (path === "/rest/v1/dashboard_acesso_web?select=permitido") {
      return Promise.resolve(Response.json([{ permitido: authorized }]));
    }
    if (path.startsWith("/rest/v1/dashboard_tarefas_web?")) {
      assert.equal(init.method, "GET");
      return Promise.resolve(Response.json([{ titulo: "Atividade de teste" }]));
    }
    assert.equal(path, "/rest/v1/rpc/dashboard_salvar_tarefa");
    assert.equal(init.method, "POST");
    assert.deepEqual(JSON.parse(String(init.body)), {
      p_dados: { titulo: "Ler", area_codigo: "estudos" },
    });
    return Promise.resolve(Response.json({ id: "teste", atualizado_em: "2026-01-01T00:00:00Z" }));
  });
  return { handle, calls };
}

Deno.test("descoberta pública, desafio OAuth, CORS e bloqueio de origens desconhecidas", async () => {
  const { handle, calls } = fixture();
  const unauthenticated = await handle(new Request(endpoint, { method: "POST" }));
  assert.equal(unauthenticated.status, 401);
  assert.equal(
    unauthenticated.headers.get("www-authenticate"),
    'Bearer resource_metadata="' + metadata + '"',
  );
  assert.deepEqual(await (await handle(new Request(metadata))).json(), {
    resource: endpoint,
    authorization_servers: [base + "/auth/v1"],
    bearer_methods_supported: ["header"],
  });
  for (const origin of [base, "https://chatgpt.com", "http://localhost:5173"]) {
    const preflight = await handle(new Request(endpoint, { method: "OPTIONS", headers: { origin } }));
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
  }
  for (const origin of ["null", "https://chatgpt.com.example.org", "http://localhost.example.org"]) {
    assert.equal((await handle(post(list, { origin }))).status, 403);
  }
  assert.equal(calls.length, 0);
});

Deno.test("uma sessão inválida ou fora da lista não recebe ferramentas nem erros internos", async () => {
  const denied = fixture(false);
  assert.equal((await denied.handle(post(list))).status, 403);
  assert.equal(denied.calls.length, 2);
  for (const status of [401, 403, 503]) {
    const handle = createHandler(
      base,
      "chave",
      () => Promise.resolve(new Response("detalhes privados", { status })),
    );
    const result = await handle(post(list));
    assert.equal(result.status, status === 503 ? 502 : 401);
    assert.doesNotMatch(await result.text(), /privados/);
  }
});

Deno.test("transporte JSON sem sessão revalida cada requisição, consulta e salva com o mesmo token", async () => {
  const { handle, calls } = fixture();
  const init = await handle(post({
    ...list,
    method: "initialize",
    params: {
      protocolVersion: "2025-11-25",
      clientInfo: { name: "teste", version: "1" },
      capabilities: {},
    },
  }));
  assert.equal((await init.json()).result.serverInfo.name, "central-mcp");
  assert.equal(init.headers.has("mcp-session-id"), false);
  const result = await handle(post(list, { origin: "https://chatgpt.com" }));
  assert.equal(result.headers.get("cache-control"), "no-store");
  assert.equal((await result.json()).result.tools.length, 4);
  const call = async (name: string, args: Record<string, string>) => {
    const res = await handle(post({ ...list, method: "tools/call", params: { name, arguments: args } }));
    return (await res.json()).result.structuredContent;
  };
  assert.equal((await call("listar_atividades", {})).atividades[0].titulo, "Atividade de teste");
  assert.equal(
    (await call("criar_atividade", { titulo: "Ler", area_codigo: "estudos" })).atividade.id,
    "teste",
  );
  assert.equal(calls.filter((x) => x === "/auth/v1/user").length, 4);
  assert.equal(calls.filter((x) => x === "/rest/v1/dashboard_acesso_web?select=permitido").length, 4);
});

Deno.test("o servidor recusa lotes, carga excessiva e métodos sem suporte", async () => {
  const { handle } = fixture();
  assert.equal((await handle(post([list, list]))).status, 400);
  assert.equal((await handle(post("x".repeat(65536)))).status, 413);
  assert.equal((await handle(new Request(endpoint, { headers }))).status, 405);
});
