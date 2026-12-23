import { createHandler } from "./http.ts";

const url = Deno.env.get("SUPABASE_URL");
const key = Deno.env.get("SUPABASE_ANON_KEY");
if (!url || !key) throw new Error("Configuração incompleta do Supabase.");

Deno.serve(createHandler(url, key));
