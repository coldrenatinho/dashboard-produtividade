import * as api from './api.js';
import { statuses, zone, today, dateLabel, groups, isOpen, isLate, isDue, filterTasks, demoData } from './activities.js';

const $ = id => document.getElementById(id);
const all = query => [...document.querySelectorAll(query)];
const el = (type, text, cls) => {
  const node = document.createElement(type);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const svg = (type, attrs = {}) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', type);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
};
function icon(name) {
  const node = svg('svg', { class: 'icon', 'aria-hidden': true });
  node.append(svg('use', { href: './assets/icons.svg#' + name }));
  return node;
}
function button(text, cls, action, symbol) {
  const b = el('button', text, cls);
  b.onclick = action;
  if (symbol) b.prepend(icon(symbol));
  return b;
}
const label = s => statuses[s] || (s || '').replaceAll('_', ' ');
const empty = text => el('p', text, 'empty');
const options = (id, items, initial) => {
  const current = $(id).value;
  $(id).replaceChildren(...items.map(([v, text]) => new Option(text, v)));
  $(id).value = initial ?? (items.some(([v]) => v === current) ? current : items[0]?.[0]);
};
const sections = {
  overview: 'Visão geral', tasks: 'Atividades', projects: 'Projetos', habits: 'Hábitos',
  opportunities: 'Vagas e candidaturas', news: 'Notícias de tecnologia', routines: 'Rotinas', agents: 'Agentes', connections: 'Integrações'
};
const pageSize = 7;
let data = demoData(), token = null, generation = 0, expiry, toastTimer;
let view = 'overview', filter = 'all', page = 0, editing = null;
let saving = false, loading = false, lastUpdate;
const areaColor = name => 'c' + (data.areas.findIndex(a => a.nome === name) % 7 + 1);
const areaOptions = () => data.areas.map(a => [a.codigo, a.nome]);
const agentNames = () => groups(data.tarefas, 'agente').map(([name]) => [name, name]);

function notify(text) {
  clearTimeout(toastTimer);
  $('toast').textContent = text;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3800);
}
function banner(message = '') {
  $('banner').hidden = !message;
  $('banner').textContent = message;
}
function clearFilters() {
  filter = 'all';
  page = 0;
  for (const id of ['areaFilter', 'statusFilter', 'agentFilter', 'search']) $(id).value = '';
  $('sort').value = 'prazo';
}
function showFilters(open) {
  $('filters').hidden = !open;
  $('filterToggle').setAttribute('aria-expanded', String(open));
}
function navigate(next, reset = true) {
  if ($('drawer').open) $('drawer').close();
  view = next;
  if (reset) {
    clearFilters();
    showFilters(next === 'tasks');
  }
  render();
  window.scrollTo(0, 0);
}
function selectFilter(key) {
  clearFilters();
  filter = key;
  renderList();
}
function showGroup(id, value) {
  clearFilters();
  $(id).value = value;
  showFilters(true);
  navigate('tasks', false);
}
function renderMetrics(tasks) {
  const date = today();
  const counts = [
    ['open', 'Em aberto', 'ListTodo', tasks.filter(isOpen).length],
    ['today', 'Para hoje', 'CalendarDays', tasks.filter(t => isDue(t, date)).length],
    ['late', 'Atrasadas', 'Clock3', tasks.filter(t => isLate(t, date)).length],
    ['done', 'Concluídas', 'CircleCheckBig', tasks.filter(t => t.status === 'concluida').length]
  ];
  $('openCount').textContent = counts[0][3];
  $('kpis').replaceChildren(...counts.map(([key, name, symbol, n]) => {
    const node = button('', 'metric ' + key, () => selectFilter(filter === key ? 'all' : key));
    node.dataset.metric = key;
    const mark = el('span', '', 'mark');
    mark.append(icon(symbol));
    const text = el('span', '', 'stat');
    text.append(el('span', name), el('strong', n));
    node.append(mark, text);
    return node;
  }));
}

function taskRow(t) {
  const tr = el('tr');
  tr.setAttribute('role', 'row');
  const cell = (heading, cls) => {
    const td = el('td', '', cls);
    td.setAttribute('role', 'cell');
    if (heading) {
      const mobile = el('span', heading, 'task-label');
      mobile.setAttribute('aria-hidden', 'true');
      td.append(mobile);
    }
    tr.append(td);
    return td;
  };
  const done = t.status === 'concluida';
  const main = el('div', '', 'task');
  const check = button('', 'check', () => commit({ status: done ? 'pendente' : 'concluida' }, t), 'Check');
  check.setAttribute('role', 'checkbox');
  check.setAttribute('aria-checked', String(done));
  check.setAttribute('aria-label', (done ? 'Reabrir ' : 'Concluir ') + t.titulo);
  check.disabled = t.status === 'cancelada' || saving;
  const body = el('div', '', 'task-content');
  const title = button(t.titulo, 'task-title', () => edit(t));
  const meta = el('span', '', 'meta');
  meta.append(el('i', '', 'dot ' + areaColor(t.area)), el('span', t.area));
  if (t.status !== 'pendente') meta.append(el('span', label(t.status), 'state ' + t.status));
  if (t.agente) {
    const name = el('span', t.agente, 'assigned');
    name.prepend(icon('Bot'));
    meta.append(name);
  }
  if (view === 'tasks' && t.projeto) meta.append(el('span', t.projeto, 'project-name'));
  body.append(title, meta);
  main.append(check, body);
  cell('', 'title-col').append(main);
  tr.classList.toggle('closed', !isOpen(t));
  const date = today();
  const due = el('span', t.prazo === date ? 'Hoje' : dateLabel(t.prazo), 'date');
  if (isLate(t, date)) due.classList.add('overdue');
  due.prepend(icon('CalendarDays'));
  cell('Prazo', 'date-col').append(due);
  const priority = el('span', ['', 'Alta', 'Média', 'Baixa'][t.prioridade], 'priority p' + t.prioridade);
  priority.prepend(icon('Flag'));
  cell('Prioridade', 'priority-col').append(priority);
  const more = button('', 'icon-btn', () => edit(t), 'Pencil');
  more.title = 'Editar ' + t.titulo;
  more.setAttribute('aria-label', more.title);
  cell('', 'edit-col').append(more);
  return tr;
}
function renderList() {
  for (const b of all('[data-filter], [data-metric]')) {
    b.setAttribute('aria-pressed', String((b.dataset.filter || b.dataset.metric) === filter));
  }
  $('listHeading').textContent = filter === 'open' ? 'Atividades em aberto' : 'Minhas atividades';
  const filtered = filterTasks(data.tarefas, {
    filter, search: $('search').value, area: $('areaFilter').value, agent: $('agentFilter').value,
    status: $('statusFilter').value, sort: $('sort').value
  });
  const active = ['areaFilter', 'statusFilter', 'agentFilter'].filter(id => $(id).value).length;
  $('filterToggle').classList.toggle('highlight', !!active);
  $('filterToggle').lastChild.textContent = active ? 'Filtros (' + active + ')' : 'Filtros';
  page = Math.max(0, Math.min(page, Math.ceil(filtered.length / pageSize) - 1));
  const start = page * pageSize;
  const end = Math.min(start + pageSize, filtered.length);
  $('taskTable').replaceChildren(...filtered.slice(start, end).map(taskRow));
  if (!filtered.length) {
    const row = $('taskTable').insertRow();
    const td = row.insertCell();
    td.colSpan = 4;
    td.append(empty('Nenhum resultado.'), button('Limpar filtros', 'link', () => selectFilter('all')));
  }
  $('taskCount').textContent = (end ? (start + 1) + '–' + end + ' de ' : '') + filtered.length +
    (filtered.length === 1 ? ' atividade' : ' atividades');
  $('prev').disabled = !page;
  $('next').disabled = end >= filtered.length;
}

function renderAreas(tasks) {
  const open = tasks.filter(isOpen);
  const counts = groups(open, 'area');
  const ring = svg('svg', { viewBox: '0 0 120 120', 'aria-hidden': true });
  let offset = 0;
  if (!counts.length) ring.append(svg('circle', { cx: 60, cy: 60, r: 52, class: 'base' }));
  for (const [name, count] of counts) {
    const percentage = count / open.length * 100;
    const size = percentage - (counts.length > 1 ? Math.min(0.8, percentage / 3) : 0);
    ring.append(svg('circle', {
      cx: 60, cy: 60, r: 52, pathLength: 100, class: areaColor(name),
      'stroke-dasharray': size + ' ' + (100 - size), 'stroke-dashoffset': -offset
    }));
    offset += percentage;
  }
  const total = el('div');
  total.append(el('strong', open.length), el('small', 'Em aberto'));
  $('chart').replaceChildren(ring, total);
  $('areas').replaceChildren(...counts.map(([name, n]) => {
    const area = data.areas.find(a => a.nome === name);
    const b = button('', 'area', () => {
      showGroup('areaFilter', area.codigo);
      filter = 'open';
      renderList();
    });
    b.append(el('i', '', 'dot ' + areaColor(name)), el('span', name), el('strong', n));
    return b;
  }));
}
function entry(title, sub, detail, action, symbol) {
  const row = action ? button('', 'entry', action) : el('div', '', 'entry');
  const text = el('span', '', 'entry-text');
  text.append(el('strong', title), el('small', sub));
  if (symbol) {
    const mark = el('span', '', 'mark');
    mark.append(icon(symbol));
    row.append(mark);
  }
  row.append(text);
  if (detail) row.append(el('span', detail, 'badge'));
  if (action) row.append(icon('ChevronRight'));
  return row;
}
function agentRows() {
  return groups(data.tarefas, 'agente').map(([name, total]) => {
    const pending = data.tarefas.filter(t => t.agente === name && isOpen(t)).length;
    return entry(name, pending + ' em aberto de ' + total, '', () => showGroup('agentFilter', name), 'Bot');
  });
}

const NEWS_HOSTS = { Kubernetes: 'kubernetes.io', AWS: 'aws.amazon.com', Cloudflare: 'blog.cloudflare.com' };
let newsPromise;
function loadNews(container) {
  // Public static data only; never attach an authentication token or cookies.
  newsPromise ??= fetch('./news.json', { credentials: 'omit', cache: 'no-cache', redirect: 'error', signal: AbortSignal.timeout(6000) })
    .then(async response => {
      if (!response.ok) throw new Error();
      const snapshot = await response.json();
      if (!Array.isArray(snapshot.items)) throw new Error();
      const items = snapshot.items.slice(0, 12).flatMap(item => {
        if (!item || typeof item.title !== 'string' || !item.title.trim() ||
            !Object.hasOwn(NEWS_HOSTS, item.source)) return [];
        let url;
        try { url = new URL(item.url); } catch { return []; }
        const at = new Date(item.at);
        if (url.protocol !== 'https:' || url.hostname !== NEWS_HOSTS[item.source] || url.username || url.password ||
            !Number.isFinite(at.valueOf()) || at > new Date()) return [];
        return [{ title: item.title.trim().slice(0, 240), source: item.source, url: url.href, at }];
      });
      return { items, timestamp: new Date(snapshot.updatedAt) };
    }).catch(() => { newsPromise = null; return null; });
  newsPromise.then(snapshot => {
    if (!container.isConnected) return;
    if (!snapshot?.items.length) {
      container.replaceChildren(el('p', 'Notícias indisponíveis agora. Consulte as fontes oficiais abaixo.'));
      return;
    }
    const formatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeZone: zone });
    const validTimestamp = Number.isFinite(snapshot.timestamp.valueOf()) && snapshot.timestamp <= new Date();
    const info = el('p', validTimestamp ? 'Última atualização do conteúdo: ' + formatter.format(snapshot.timestamp) :
      'Último conteúdo disponível.');
    const cards = snapshot.items.map(item => {
      const row = el('div', '', 'newsSource');
      const a = el('a', item.title);
      a.href = item.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      row.append(a, el('p', item.source + ' · ' + formatter.format(item.at)));
      return row;
    });
    container.replaceChildren(info, ...cards);
  });
}

function renderDetails() {
  const details = $('details');
  details.replaceChildren();
  const panel = (name, ...nodes) => {
    const card = el('section', '', 'card');
    card.append(el('h2', name), ...nodes);
    details.append(card);
  };
  const rows = {
    projects: () => data.projetos.map(p => {
      const tasks = data.tarefas.filter(t => t.projeto_id === p.id && t.status !== 'cancelada');
      const done = tasks.filter(t => t.status === 'concluida').length;
      return entry(p.nome, p.area + ' · ' + done + ' de ' + tasks.length + ' concluídas', label(p.status), () => {
        clearFilters();
        $('search').value = p.nome;
        showFilters(true);
        navigate('tasks', false);
      }, 'FolderKanban');
    }),
    routines: () => data.rotinas.map(r => entry(r.nome, [r.area, label(r.frequencia), r.horario?.slice(0, 5),
      r.origem].filter(Boolean).join(' · '), label(r.estado))),
    opportunities: () => data.oportunidades.map(o => entry(o.titulo, [o.organizacao, label(o.tipo),
      dateLabel(o.prazo)].filter(Boolean).join(' · '), label(o.status))),
    habits: () => data.habitos.map(h => entry(h.nome, label(h.frequencia) + ' · ' +
      h.minutos_registrados + ' min', h.dias_concluidos + ' dias')),
    agents: agentRows
  };
  if (rows[view]) {
    const items = rows[view]();
    const names = { projects: 'Progresso por projeto', routines: 'Rotinas cadastradas',
      opportunities: 'Oportunidades cadastradas', habits: 'Nesta semana', agents: 'Atividades por agente' };
    panel(names[view], ...items.length ? items : [empty('Nenhum registro por aqui.')]);
    if (view === 'agents') panel('Como atribuir atividades',
      el('p', 'Informe o nome do agente ao criar ou editar uma atividade. Depois de conectar o MCP, peça ao agente para consultar sua fila. A atribuição sozinha não inicia uma execução.'),
      button('Ver integrações', 'link', () => navigate('connections'), 'Cable'));
  }
  if (view === 'news') {
    const sources = [['Kubernetes', 'Atualizações oficiais e documentação técnica', 'https://kubernetes.io/blog/'],
      ['AWS', 'Novidades de Cloud e serviços', 'https://aws.amazon.com/blogs/aws/'],
      ['Cloudflare', 'Infraestrutura, redes e segurança', 'https://blog.cloudflare.com/']];
    const items = sources.map(([title, desc, url]) => {
      const item = el('div', '', 'newsSource');
      const link = el('a', title);
      link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      item.append(link, el('p', desc)); return item;
    });
    const feed = el('div');
    feed.append(el('p', 'Carregando notícias públicas…'));
    panel('Últimas notícias', feed);
    loadNews(feed);
    panel('Fontes oficiais', el('p', 'Acompanhe as fontes originais. O painel mantém o último conteúdo disponível se uma fonte falhar.'), ...items);
  }
  if (view === 'connections') {
    const url = el('input');
    url.readOnly = true;
    url.value = api.mcpUrl;
    url.setAttribute('aria-label', 'URL do MCP');
    const copy = button('Copiar URL', 'secondary', async () => {
      try { await navigator.clipboard.writeText(url.value); notify('URL copiada.'); }
      catch { url.select(); notify('Selecione e copie a URL.'); }
    }, 'Copy');
    panel('Supabase', el('p', token ? 'Sessão autorizada. O painel consulta as atualizações a cada minuto enquanto está visível.' :
      'Demonstração com dados fictícios. Entre para acessar e salvar as atividades da sua conta.'),
      button(token ? 'Atualizar dados' : 'Entrar', 'secondary', () => token ? refresh() : openLogin()));
    panel('Dots e outros agentes', el('p', 'No ChatGPT, abra Plugins e adicione um servidor MCP personalizado com a URL abaixo. Selecione OAuth e autorize a conexão com a conta da Central.'),
      url, copy, el('p', 'O servidor oferece consulta ao catálogo, busca, criação e edição de atividades. A configuração depende do servidor OAuth do Supabase.'),
      el('small', 'Exemplo de pedido ao Dot · “Liste minhas atividades em aberto com prazo para hoje.”'));
  }
}

function render() {
  const list = view === 'overview' || view === 'tasks';
  document.title = sections[view] + ' · Central';
  $('title').textContent = sections[view];
  const date = new Intl.DateTimeFormat('pt-BR', { timeZone: zone, dateStyle: 'full' }).format(new Date());
  $('todayDate').textContent = date[0].toUpperCase() + date.slice(1);
  for (const b of all('[data-page]')) {
    if (view === b.dataset.page) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  $('layout').hidden = !list;
  $('layout').classList.toggle('wide', view === 'tasks');
  $('summary').hidden = $('kpis').hidden = view !== 'overview';
  $('details').hidden = list;
  $('login').hidden = !!token;
  $('logout').hidden = $('reload').hidden = !token;
  $('account').textContent = token ? 'Minha conta' : 'Visitante';
  $('avatar').replaceChildren(icon('UserRound'));
  $('mode').textContent = token ? 'Sessão protegida' : 'Dados fictícios';
  $('sessionInfo').replaceChildren(icon(token ? 'CircleCheckBig' : 'CloudOff'), token ? 'Atualizado às ' +
    lastUpdate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: zone }) : 'Demonstração');
  $('sessionInfo').classList.toggle('synced', !!token);
  options('areaFilter', [['', 'Todas as áreas'], ...areaOptions()]);
  options('agentFilter', [['', 'Todos os agentes'], ...agentNames()]);
  renderMetrics(data.tarefas);
  renderList();
  renderAreas(data.tarefas);
  const agents = agentRows().slice(0, 3);
  $('shortAgents').replaceChildren(...agents.length ? agents : [empty('Nenhuma atividade atribuída.')]);
  renderDetails();
}

function projectsForArea(id = '') {
  const related = data.projetos.filter(p => p.area_codigo === $('taskArea').value);
  options('taskProject', [['', 'Sem projeto'], ...related.map(p => [p.id, p.nome])], id);
}
function edit(task = null) {
  if (saving) return;
  editing = task;
  $('taskForm').reset();
  $('editorTitle').textContent = task ? 'Editar atividade' : 'Nova atividade';
  $('saveError').textContent = '';
  $('temporary').hidden = !!token;
  $('taskTitle').value = task?.titulo || '';
  options('taskArea', [['', 'Selecione uma área'], ...areaOptions()], task?.area_codigo || $('areaFilter').value);
  projectsForArea(task?.projeto_id);
  $('priority').value = task?.prioridade ?? 2;
  $('taskStatus').value = task?.status ?? 'pendente';
  $('due').value = task ? task.prazo || '' : today();
  $('estimate').value = task?.estimativa_min || '';
  $('agent').value = task ? task.agente || '' : $('agentFilter').value;
  options('names', agentNames());
  $('editor').showModal();
}
function localSave(fields, task) {
  return {
    id: task?.id ?? crypto.randomUUID(), ...task, ...fields,
    area: data.areas.find(a => a.codigo === (fields.area_codigo || task?.area_codigo))?.nome,
    projeto: data.projetos.find(p => p.id === ('projeto_id' in fields ? fields.projeto_id : task?.projeto_id))?.nome
  };
}
function toggleSave(value) {
  saving = value;
  $('save').disabled = $('newTask').disabled = value;
  for (const btn of all('#editor [data-close]')) btn.disabled = value;
}
async function commit(fields, task) {
  if (saving) return;
  const g = ++generation;
  toggleSave(true);
  loading = false;
  $('reload').disabled = true;
  $('saveError').textContent = '';
  try {
    const saved = token ? await api.save(token, fields, task) : localSave(fields, task);
    if (g !== generation) return;
    if (task) data.tarefas = data.tarefas.map(t => t.id === task.id ? saved : t);
    else data.tarefas.unshift(saved);
    if ($('editor').open) {
      $('editor').close();
      if (!task) {
        clearFilters();
        if (!['overview', 'tasks'].includes(view)) view = 'tasks';
        const position = filterTasks(data.tarefas, { search: '', filter: 'all' }).findIndex(t => t.id === saved.id);
        page = Math.floor(position / pageSize);
      }
    }
    banner();
    notify((task ? 'Atividade atualizada' : 'Atividade criada') + (token ? '.' : ' na demonstração.'));
  } catch (error) {
    if (g !== generation) return;
    if (error.status === 401 || error.status === 403) return exitSession('Sessão encerrada. Entre novamente.');
    const conflict = error.status === 409;
    const msg = conflict ? 'Outro usuário ou agente alterou a atividade. Confira a nova versão antes de editar.' :
      error.status === 400 ? 'Confira os campos e se o projeto pertence à área.' :
      'Não foi possível confirmar a gravação. Atualize a lista antes de tentar de novo.';
    if (conflict) {
      $('editor').close();
      toggleSave(false);
      await refresh();
      if (g === generation) banner(msg);
    } else if ($('editor').open) $('saveError').textContent = msg;
    else banner(msg);
  } finally {
    if (g === generation) {
      toggleSave(false);
      $('reload').disabled = false;
      render();
    }
  }
}
$('taskArea').onchange = () => projectsForArea();
$('editor').oncancel = e => { if (saving) e.preventDefault(); };
$('editor').onclose = () => { editing = null; $('taskForm').reset(); };
$('taskForm').onsubmit = e => {
  e.preventDefault();
  const titulo = $('taskTitle').value.trim();
  if (!titulo) {
    $('saveError').textContent = 'Informe um título para a atividade.';
    $('taskTitle').focus();
    return;
  }
  commit({
    titulo, area_codigo: $('taskArea').value, projeto_id: $('taskProject').value || null,
    prioridade: Number($('priority').value), status: $('taskStatus').value, prazo: $('due').value || null,
    estimativa_min: Number($('estimate').value) || null, agente: $('agent').value.trim() || null
  }, editing);
};

async function updateGoogleAvailability() {
  $('googleLogin').disabled = true;
  $('googleStatus').textContent = 'Verificando disponibilidade do Google…';
  try {
    const available = await api.googleAvailable();
    if (!$('auth').open) return;
    $('googleLogin').disabled = !available || $('signin').disabled;
    $('googleStatus').textContent = available ? 'Use a conta Google autorizada.' : 'Login Google ainda não ativado. Use e-mail e senha.';
  } catch {
    if ($('auth').open) $('googleStatus').textContent = 'Google indisponível. Use e-mail e senha.';
  }
}

function openLogin(message = '') {
  $('loginError').textContent = message;
  if (!$('auth').open) $('auth').showModal();
  updateGoogleAvailability();
}

async function activateSession(session, g) {
  if (g !== generation) return;
  if (!session.access_token || !Number.isFinite(session.expires_in) || session.expires_in <= 0) throw new Error();
  const loaded = await api.load(session.access_token);
  if (g !== generation) return;
  data = loaded;
  token = session.access_token;
  lastUpdate = new Date();
  expiry = setTimeout(() => exitSession('Sessão expirada. Entre novamente.'), (session.expires_in - 1) * 1000);
  if ($('auth').open) $('auth').close();
  $('toast').hidden = true;
  banner();
  navigate('overview');
}

$('googleLogin').onclick = async () => {
  if ($('googleLogin').disabled || $('signin').disabled) return;
  $('googleLogin').disabled = $('signin').disabled = true;
  $('loginError').textContent = '';
  try { await api.beginGoogle(); }
  catch {
    $('signin').disabled = false;
    $('loginError').textContent = 'Não foi possível iniciar o login Google. Use e-mail e senha.';
    updateGoogleAvailability();
  }
};

async function completeGoogleLogin() {
  const callback = api.takeGoogleCallback();
  if (!callback) return;
  if (callback.error) return openLogin('Não foi possível concluir o login Google. Inicie novamente.');
  const g = ++generation;
  openLogin();
  $('signin').disabled = $('googleLogin').disabled = true;
  $('loginError').textContent = 'Concluindo autenticação…';
  let session;
  try {
    session = await api.exchangeGoogle(callback);
    await activateSession(session, g);
  } catch (error) {
    if (g === generation) $('loginError').textContent = error.status === 403 ?
      'Conta ainda não autorizada para este painel.' : 'Não foi possível concluir o login Google. Inicie novamente.';
  } finally {
    if (session?.access_token && session.access_token !== token) api.logout(session.access_token).catch(() => {});
    if (g === generation) { $('signin').disabled = false; if ($('auth').open) updateGoogleAvailability(); }
  }
}
function exitSession(message) {
  generation++;
  const previous = token;
  token = null;
  clearTimeout(expiry);
  if (previous) api.logout(previous).catch(() => {});
  for (const dialog of all('dialog[open]')) dialog.close();
  $('loginForm').reset();
  $('taskForm').reset();
  $('names').replaceChildren();
  $('taskArea').replaceChildren();
  $('taskProject').replaceChildren();
  $('toast').hidden = true;
  $('reload').disabled = loading = false;
  toggleSave(false);
  data = demoData();
  banner();
  navigate('overview');
  if (message) openLogin(message);
}
$('auth').onclose = () => {
  $('loginForm').reset();
  if (!token) generation++;
  $('signin').disabled = false;
};
$('loginForm').onsubmit = async e => {
  e.preventDefault();
  if ($('signin').disabled) return;
  const g = ++generation;
  $('signin').disabled = $('googleLogin').disabled = true;
  $('loginError').textContent = '';
  let session;
  try {
    const pending = api.login($('email').value.trim(), $('password').value);
    $('password').value = '';
    session = await pending;
    await activateSession(session, g);
  } catch (error) {
    if (g !== generation) return;
    $('loginError').textContent = error.status === 403 ? 'Conta ainda não autorizada para este painel.' :
      session ? 'Não foi possível carregar seus dados.' : 'Não foi possível entrar. Confira seu e-mail e sua senha.';
  } finally {
    if (session?.access_token && session.access_token !== token) api.logout(session.access_token).catch(() => {});
    if (g === generation) { $('signin').disabled = false; if ($('auth').open) updateGoogleAvailability(); }
  }
};
async function refresh() {
  if (!token || saving || loading || $('editor').open) return;
  const g = generation;
  $('reload').disabled = loading = true;
  try {
    const loaded = await api.load(token);
    if (g !== generation) return;
    data = loaded;
    lastUpdate = new Date();
    banner();
    render();
  } catch (error) {
    if (g !== generation) return;
    if (error.status === 401 || error.status === 403) exitSession('Acesso encerrado. Entre novamente.');
    else banner('Não foi possível atualizar. A lista mostra os últimos dados recebidos.');
  } finally {
    if (g === generation) $('reload').disabled = loading = false;
  }
}
$('login').onclick = () => openLogin();
$('logout').onclick = () => exitSession();
$('reload').onclick = refresh;
setInterval(() => { if (!document.hidden) refresh(); }, 60000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && token && Date.now() - lastUpdate.getTime() > 30000) refresh();
});

for (const node of all('[data-icon]')) node.prepend(icon(node.dataset.icon));
for (const b of all('[data-page], [data-go]')) b.onclick = () => navigate(b.dataset.page || b.dataset.go);
for (const b of all('[data-filter]')) b.onclick = () => {
  filter = b.dataset.filter;
  page = 0;
  $('statusFilter').value = '';
  renderList();
};
for (const b of all('[data-close]')) b.onclick = () => b.closest('dialog').close();
$('menu').onclick = () => {
  $('drawer').append($('sidebar'));
  $('drawer').showModal();
  $('menu').setAttribute('aria-expanded', 'true');
};
$('closeMenu').onclick = () => $('drawer').close();
$('drawer').onclick = e => { if (e.target === $('drawer')) $('drawer').close(); };
$('drawer').onclose = () => {
  document.body.prepend($('sidebar'));
  $('menu').setAttribute('aria-expanded', 'false');
};
matchMedia('(min-width: 981px)').onchange = e => { if (e.matches) $('drawer').close(); };
$('newTask').onclick = () => edit();
$('filterToggle').onclick = () => showFilters($('filters').hidden);
$('clear').onclick = () => selectFilter('all');
$('prev').onclick = () => { page--; renderList(); };
$('next').onclick = () => { page++; renderList(); };
options('taskStatus', Object.entries(statuses));
options('statusFilter', [['', 'Todos os status'], ...Object.entries(statuses)]);
for (const id of ['search', 'statusFilter', 'agentFilter', 'areaFilter', 'sort']) {
  $(id).oninput = () => {
    page = 0;
    if (id === 'statusFilter') filter = 'all';
    if (id === 'search' && !['overview', 'tasks'].includes(view)) navigate('tasks', false);
    else renderList();
  };
}
document.addEventListener('keydown', e => {
  if (e.key === '/' && !document.querySelector('dialog[open]') &&
      !e.target.closest('input,select,textarea') && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    $('search').focus();
  }
});
render();
completeGoogleLogin();
