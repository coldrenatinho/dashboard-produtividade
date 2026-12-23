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
