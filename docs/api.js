import { CONFIG } from './config.js';

export const mcpUrl = CONFIG.url + '/functions/v1/central-mcp';

async function request(path, token, body) {
  const response = await fetch(CONFIG.url + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      apikey: CONFIG.publishableKey, 'Content-Type': 'application/json',
      ...(token && { Authorization: 'Bearer ' + token })
    },
    body: body && JSON.stringify(body),
    cache: 'no-store', credentials: 'omit', redirect: 'error',
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw Object.assign(new Error('HTTP ' + response.status), { status: response.status });
  return response.status === 204 ? null : response.json();
}

export const login = (email, password) => request('/auth/v1/token?grant_type=password', null, { email, password });
export const logout = token => request('/auth/v1/logout?scope=local', token, {});

const googleFlowKey = 'central-google-pkce-v1';
const googleRedirect = 'https://coldrenatinho.github.io/dashboard-produtividade/';
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

const googleOriginAllowed = () => location.origin === new URL(googleRedirect).origin &&
  ['/dashboard-produtividade/', '/dashboard-produtividade/index.html'].includes(location.pathname);

export async function googleAvailable() {
  // No OAuth or provider discovery outside the configured production origin.
  if (!googleOriginAllowed()) return false;
  const settings = await request('/auth/v1/settings', null);
  return settings?.external?.google === true;
}

// The verifier exists only in this tab, until the callback consumes it.
export async function beginGoogle() {
  if (!googleOriginAllowed()) throw new Error();
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  sessionStorage.setItem(googleFlowKey, JSON.stringify({ verifier, created: Date.now() }));
  const url = new URL(CONFIG.url + '/auth/v1/authorize');
  url.search = new URLSearchParams({ provider: 'google', redirect_to: googleRedirect,
    code_challenge: b64url(new Uint8Array(hash)), code_challenge_method: 's256', prompt: 'select_account' }).toString();
  location.assign(url.href);
}

export function takeGoogleCallback() {
  const url = new URL(location.href);
  const isCallback = url.searchParams.has('code') || url.searchParams.has('error') ||
    url.hash.includes('error=') || url.hash.includes('access_token=');
  if (!isCallback) return null;
  // Strip all sensitive callback fields before loading any account data.
  const code = url.searchParams.get('code');
  const good = !!code && !url.searchParams.has('error') && !url.hash;
  history.replaceState(null, '', url.pathname);
  let flow;
  try {
    const raw = sessionStorage.getItem(googleFlowKey);
    sessionStorage.removeItem(googleFlowKey);
    flow = JSON.parse(raw);
  } catch { return { error: true }; }
  if (!good || !flow || !/^[A-Za-z0-9_-]{43}$/.test(flow.verifier) ||
      !Number.isFinite(flow.created) || Date.now() < flow.created || Date.now() - flow.created > 10 * 60 * 1000)
    return { error: true };
  return { code, verifier: flow.verifier };
}

export const exchangeGoogle = ({ code, verifier }) => request('/auth/v1/token?grant_type=pkce', null,
  { auth_code: code, code_verifier: verifier });


export async function load(token) {
  const access = await request('/rest/v1/dashboard_acesso_web?select=permitido', token);
  if (access?.length !== 1 || access[0].permitido !== true) throw Object.assign(new Error(), { status: 403 });
  const views = ['tarefas', 'areas', 'projetos', 'rotinas', 'oportunidades', 'habitos'];
  const entries = await Promise.all(views.map(async name => {
    const path = '/rest/v1/dashboard_' + name + '_web?select=*';
    if (name !== 'tarefas') return [name, await request(path, token)];
    const tasks = [];
    let batch;
    do {
      batch = await request(path + '&order=id&limit=500&offset=' + tasks.length, token);
      tasks.push(...batch);
    } while (batch.length === 500);
    return [name, tasks];
  }));
  return Object.fromEntries(entries);
}

export async function save(token, fields, task) {
  const result = await request('/rest/v1/rpc/dashboard_salvar_tarefa', token, {
    p_dados: fields, ...(task && { p_id: task.id, p_versao: task.atualizado_em })
  });
  const saved = Array.isArray(result) ? result[0] : result;
  if (!saved?.id || !saved.atualizado_em) throw new Error('Resposta inválida');
  return saved;
}
