import { CONFIG } from './config.js';

const $ = id => document.getElementById(id);
const ids = new URLSearchParams(location.search).getAll('authorization_id');
const authorizationId = ids[0];
const endpoint = '/auth/v1/oauth/authorizations/' + authorizationId;
const expired = 'A sessão ou a solicitação expirou. Inicie uma nova conexão no ChatGPT.';
const blocked = 'O destino da solicitação não pôde ser confirmado. Inicie a conexão pelo ChatGPT.';
const session = new AbortController();
let token, timer, redirectUri, previousRedirect;

function status(message, error = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
}

function finish(message, error = true) {
  session.abort();
  clearTimeout(timer);
  token = previousRedirect = null;
  $('login').reset();
  for (const id of ['review', 'login', 'previous', 'actions']) $(id).hidden = true;
  $('back').hidden = false;
  for (const id of ['account', 'client', 'clientId', 'destination', 'scopes']) $(id).textContent = '';
  status(message, error);
}

async function request(path, body) {
  const headers = { apikey: CONFIG.publishableKey };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(CONFIG.url + path, {
    method: body ? 'POST' : 'GET',
    headers,
    body: JSON.stringify(body),
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.any([session.signal, AbortSignal.timeout(15000)]),
  });
  if (!res.ok) throw Object.assign(new Error(), { status: res.status });
  return res.json();
}

// O destino sempre vem do Supabase. Nunca aceite um retorno da URL da página.
function officialCallback(uri) {
  return typeof uri === 'string' &&
    /^https:\/\/chatgpt\.com\/(?:connector_platform_oauth_redirect|connector\/oauth\/[a-zA-Z0-9_-]+)$/.test(uri);
}

function validatedRedirect(raw, action) {
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (url.username || url.password || url.hash) return null;
  const target = url.origin + url.pathname;
  if (!officialCallback(target) || (redirectUri && target !== redirectUri)) return null;

  const params = url.searchParams;
  for (const key of params.keys()) {
    if (!['code', 'error', 'error_description', 'state', 'iss'].includes(key) ||
        params.getAll(key).length !== 1) return null;
  }
  if (action === 'approve' ? (!params.get('code') || params.has('error'))
                          : (params.get('error') !== 'access_denied' || params.has('code'))) return null;
  return url.href;
}

function review(details, user) {
  if (details.redirect_url) {
    // O Supabase já aprovou esta solicitação com base em um consentimento anterior.
    previousRedirect = validatedRedirect(details.redirect_url, 'approve');
    if (!previousRedirect) return finish(blocked);
    $('previous').hidden = false;
    $('deny').textContent = 'Cancelar';
    $('approve').textContent = 'Continuar';
  } else {
    if (details.authorization_id !== authorizationId || !details.client?.id ||
        !user?.id || details.user?.id !== user.id || !officialCallback(details.redirect_uri)) {
      return finish(blocked);
    }
    redirectUri = details.redirect_uri;
    $('account').textContent = user.email;
    $('client').textContent = details.client.name || 'Sem nome informado';
    $('clientId').textContent = details.client.id;
    $('destination').textContent = redirectUri;
    const scopes = new Map([
      ['openid', 'Identidade (openid)'], ['email', 'E-mail (email)'],
      ['profile', 'Perfil (profile)'], ['phone', 'Telefone (phone)'],
      ['offline_access', 'Acesso contínuo (offline_access)'],
    ]);
    $('scopes').textContent = (details.scope || '').trim().split(/\s+/)
      .map(key => scopes.get(key) || key).join(', ') || 'Nenhuma permissão adicional';
    $('review').hidden = false;
  }
  $('login').reset();
  $('login').hidden = true;
  $('actions').hidden = false;
  $('back').hidden = true;
  status('');
  $('title').focus();
}

$('login').addEventListener('submit', async event => {
  event.preventDefault();
  if ($('signIn').disabled) return;
  $('signIn').disabled = true;
  status('Verificando a solicitação…');
  try {
    const login = request('/auth/v1/token?grant_type=password', {
      email: $('email').value.trim(), password: $('password').value,
    });
    $('password').value = '';
    const auth = await login;
    if (!auth.access_token || !Number.isFinite(auth.expires_in) || auth.expires_in <= 0) {
      return finish(expired);
    }
    token = auth.access_token;
    timer = setTimeout(() => finish(expired), auth.expires_in * 1000);

    const allowed = await request('/rest/v1/dashboard_acesso_web?select=permitido');
    if (allowed.length !== 1 || allowed[0].permitido !== true) {
      return finish('Esta conta não tem acesso à Central.');
    }
    const details = await request(endpoint);
    if (!session.signal.aborted) review(details, auth.user);
  } catch (error) {
    if (session.signal.aborted) return;
    if (!token) {
      status('Não foi possível entrar. Confira seu e-mail, sua senha e a conexão.', true);
      $('signIn').disabled = false;
      $('password').focus();
    } else {
      finish([400, 401, 404].includes(error.status) ? expired :
        'Não foi possível consultar o pedido. Inicie uma nova conexão no ChatGPT.');
    }
  }
});

async function decide(action) {
  if ($('approve').disabled || !token) return;
  $('approve').disabled = $('deny').disabled = true;
  status('Processando sua escolha…');
  try {
    let next = previousRedirect;
    if (next && action === 'deny') return finish('Conexão interrompida.', false);
    if (!next) {
      const result = await request(endpoint + '/consent', { action });
      if (session.signal.aborted) return;
      next = validatedRedirect(result.redirect_url, action);
    }
    if (!next) return finish(blocked);
    finish('Voltando ao ChatGPT…', false);
    location.replace(next);
  } catch (error) {
    if (!session.signal.aborted) finish([400, 401, 404].includes(error.status) ? expired :
      'Não foi possível confirmar o resultado. Verifique a conexão no ChatGPT.');
  }
}

$('approve').addEventListener('click', () => decide('approve'));
$('deny').addEventListener('click', () => decide('deny'));
window.addEventListener('pagehide', () => finish(expired));

if (window.top !== window.self || ids.length !== 1 || !/^[A-Za-z0-9_-]{16,128}$/.test(authorizationId)) {
  finish('Abra a conexão da Central pelo ChatGPT para revisar uma solicitação válida.');
} else {
  $('login').hidden = false;
}
