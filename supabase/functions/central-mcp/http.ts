import { WebStandardStreamableHTTPServerTransport } from "npm:@modelcontextprotocol/sdk@1.32.3/server/webStandardStreamableHttp.js";
import { readRequestBody } from "npm:@modelcontextprotocol/sdk@1.32.3/server/requestBody.js";
import { createServer } from "./tools.ts";

const endpoint = "/functions/v1/central-mcp";
const discovery = "/.well-known/oauth-protected-resource";
const maxBytes = 64 * 1024;
const localOrigin = /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/;
type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export function createHandler(url: string, anonKey: string, request: Fetch = fetch) {
  const base = new URL(url).origin;
  const resource = base + endpoint;

  return async (req: Request): Promise<Response> => {
    const headers = new Headers({ "Cache-Control": "no-store", Vary: "Origin" });
    const fail = (status: number, error: string) => Response.json({ error }, { status, headers });
    const unauthorized = () => {
      headers.set("WWW-Authenticate", 'Bearer resource_metadata="' + resource + discovery + '"');
      return fail(401, "invalid_token");
    };
    const origin = req.headers.get("origin");
    if (origin !== null) {
      if (origin !== base && origin !== "https://chatgpt.com" && !localOrigin.test(origin)) {
        return fail(403, "origin_not_allowed");
      }
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("Access-Control-Expose-Headers", "WWW-Authenticate, MCP-Protocol-Version");
    }

    // O gateway pode remover o prefixo público /functions/v1 antes do encaminhamento.
    const path = new URL(req.url).pathname.replace(/^\/functions\/v1\//, "/").replace(/\/$/, "");
    const metadata = path === "/central-mcp" + discovery;
    if (!metadata && path !== "/central-mcp") return fail(404, "not_found");
    const allowed = metadata ? "GET, OPTIONS" : "POST, OPTIONS";
    if (req.method === "OPTIONS") {
      headers.set("Access-Control-Allow-Methods", allowed);
      headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type, MCP-Protocol-Version");
      return new Response(null, { status: 204, headers });
    }
    if (metadata && req.method === "GET") {
      return Response.json({
        resource,
        authorization_servers: [base + "/auth/v1"],
        bearer_methods_supported: ["header"],
      }, { headers });
    }

    const authorization = req.headers.get("authorization");
    if (!metadata && !authorization) return unauthorized();
    if (metadata || req.method !== "POST") {
      headers.set("Allow", allowed);
      return fail(405, "method_not_allowed");
    }
    if (!authorization || !/^Bearer [a-z\d._~-]+$/i.test(authorization)) return unauthorized();

    // Somente a sessão do chamador acompanha as consultas protegidas por RLS.
    async function api(path: string, body?: Record<string, unknown>) {
      const response = await request(base + path, {
        method: body ? "POST" : "GET",
        headers: { apikey: anonKey, Authorization: authorization!, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        redirect: "error",
        credentials: "omit",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw Object.assign(new Error(), { status: response.status });
      }
      return response.json();
    }

    try {
      const user = await api("/auth/v1/user");
      if (!user?.id || user.is_anonymous) return unauthorized();
      const access = await api("/rest/v1/dashboard_acesso_web?select=permitido");
      if (!Array.isArray(access) || access.length !== 1 || access[0]?.permitido !== true) {
        return fail(403, "access_denied");
      }

      // Cada chamada e cada aprovação do cliente correspondem a uma só operação MCP.
      const body = await readRequestBody(req, maxBytes);
      if (body.tooLarge) return fail(413, "payload_too_large");
      let parsedBody;
      try {
        parsedBody = JSON.parse(body.text);
      } catch {
        return fail(400, "invalid_json");
      }
      if (Array.isArray(parsedBody)) return fail(400, "batch_not_supported");

      const server = createServer(api);
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      await server.connect(transport);
      try {
        const result = await transport.handleRequest(req, { parsedBody });
        headers.forEach((value, name) => result.headers.set(name, value));
        return result;
      } finally {
        await server.close();
      }
    } catch (error) {
      const status = (error as { status?: number })?.status;
      if (status === 401 || status === 403) return unauthorized();
      return fail(502, "service_unavailable");
    }
  };
}
