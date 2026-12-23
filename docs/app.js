<<<<<<< HEAD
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
  opportunities: 'Oportunidades', routines: 'Rotinas', agents: 'Agentes', connections: 'Integrações'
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
=======
import {CONFIG} from './config.js';
import {taskPayload, demoSave, normalizeSaved} from './tasks.js';
const $ = id => document.getElementById(id);
const statuses = {pendente:'Pendente',em_andamento:'Em andamento',aguardando:'Aguardando',concluida:'Concluída',cancelada:'Cancelada'};
const zone = 'America/Cuiaba';
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
let accessToken=null, demoMode=false, data=null, expiresAt=0, expiryTimer=null, generation=0, editTarget=null, saving=false;
const el=(tag,text,cls)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=String(text);if(cls)a.className=cls;return a};
const empty=(id,msg)=>$(id).replaceChildren(el('div',msg,'empty'));
const fmtDate=d=>d?new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(d.slice(0,10)+'T12:00:00Z')):'Sem prazo';
const label=s=>statuses[s]||String(s||'—').replaceAll('_',' ');
function badge(s,cls=''){return el('span',s,'pill '+cls)}
function safeView(path){if(!/^dashboard_[a-z_]+_web(?:\?select=\*)?$/.test(path))throw Error('Rota inválida');return path}
async function request(path,init={}){
 const response=await fetch(CONFIG.url+path,{...init,headers:{apikey:CONFIG.publishableKey,'Content-Type':'application/json',...(accessToken?{Authorization:'Bearer '+accessToken}:{}),...init.headers},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!response.ok){const e=new Error('HTTP '+response.status);e.status=response.status;throw e}
 return response.status===204?null:response.json();
}
async function view(name){return request('/rest/v1/'+safeView(name+'?select=*'))}
function demoData(){
 return {areas:[{codigo:'estudos',nome:'Estudos'},{codigo:'projetos',nome:'Projetos'},{codigo:'carreira',nome:'Carreira'},{codigo:'automacoes',nome:'Automações'}],tarefas:[
  {id:'demo1',area_codigo:'estudos',projeto_id:'p1',atualizado_em:'demo-v1',titulo:'Revisar atividade de laboratório',area:'Estudos',projeto:'Aprendizado',prioridade:1,status:'pendente',prazo:today(),estimativa_min:45,situacao_prazo:'hoje'},
  {id:'demo2',area_codigo:'projetos',projeto_id:'p2',atualizado_em:'demo-v1',titulo:'Organizar próximos passos',area:'Projetos',projeto:'Planejamento',prioridade:1,status:'em_andamento',prazo:today(),estimativa_min:20,situacao_prazo:'hoje'},
  {id:'demo3',area_codigo:'carreira',projeto_id:null,atualizado_em:'demo-v1',titulo:'Aguardar retorno de uma proposta',area:'Carreira',projeto:null,prioridade:2,status:'aguardando',prazo:null},
  {id:'demo4',area_codigo:'automacoes',projeto_id:'p3',atualizado_em:'demo-v1',titulo:'Criar ambiente de teste',area:'Automações',projeto:'Laboratório',prioridade:2,status:'concluida',prazo:null}],
  projetos:[{id:'p1',area_codigo:'estudos',nome:'Aprendizado',area:'Estudos',status:'ativo'},{id:'p2',area_codigo:'projetos',nome:'Planejamento',area:'Projetos',status:'ativo'},{id:'p3',area_codigo:'automacoes',nome:'Laboratório',area:'Automações',status:'ativo'}],
  rotinas:[{nome:'Revisão semanal',area:'Projetos',frequencia:'semanal',estado:'planejada'}],
  oportunidades:[],habitos:[{nome:'Leitura',frequencia:'diaria',dias_concluidos:0,minutos_registrados:0}]};
}
function metric(name,value,detail){const m=el('div',undefined,'metric');m.append(el('small',name),el('strong',value),el('small',detail));return m}
function row(title,sub,right){const a=el('div',undefined,'row'),b=el('div');b.append(el('strong',title),el('small',sub));a.append(b);if(right)a.append(right);return a}
function render(){
 const task=data.tarefas||[],open=task.filter(x=>!['concluida','cancelada'].includes(x.status)),done=task.filter(x=>x.status==='concluida');
 const urgency=open.filter(x=>x.status!=='aguardando'&&x.prazo&&x.prazo<=today()).sort((a,b)=>a.prioridade-b.prioridade||a.prazo.localeCompare(b.prazo));
 $('todayDate').textContent=new Intl.DateTimeFormat('pt-BR',{timeZone:zone,weekday:'long',day:'numeric',month:'long'}).format(new Date()).toUpperCase();
 $('kpis').replaceChildren(metric('Tarefas abertas',open.length,'Inclui aguardando retorno'),metric('Hoje / atrasadas',urgency.length,'Ações que precisam de você'),metric('Concluídas',done.length,'Sobre '+task.length+' tarefas'),metric('Projetos ativos',(data.projetos||[]).filter(p=>p.status==='ativo').length,'Projetos em andamento'));
 $('todayCount').textContent=urgency.length+' ações';
 if(!urgency.length)empty('todayTasks','Nenhuma tarefa acionável para hoje. Consulte a agenda.');
 else $('todayTasks').replaceChildren(...urgency.map(x=>row(x.titulo,x.area+' · '+(x.estimativa_min?x.estimativa_min+' min · ':'')+fmtDate(x.prazo),badge('P'+x.prioridade,x.prioridade===1?'high':''))));
 const groups={};for(const x of open)groups[x.area]=(groups[x.area]||0)+1;
 const ordered=Object.entries(groups).sort((a,b)=>b[1]-a[1]),max=Math.max(1,...ordered.map(x=>x[1]));
 if(!ordered.length)empty('areas','Nenhuma tarefa aberta.');
 else $('areas').replaceChildren(...ordered.map(([name,count])=>{const a=el('div',undefined,'barline');const p=el('progress');p.max=max;p.value=count;p.setAttribute('aria-label',name+': '+count+' tarefas');a.append(el('span',name),p,el('span',count));return a}));
 const allAreas=[...new Set(task.map(x=>x.area))].sort(),cur=$('areaFilter').value;$('areaFilter').replaceChildren(new Option('Todas as áreas',''),...allAreas.map(a=>new Option(a,a)));if(allAreas.includes(cur))$('areaFilter').value=cur;
 renderTasks();
 const ps=data.projetos||[];
 if(!ps.length)empty('projects','Nenhum projeto registrado.');
 else $('projects').replaceChildren(...ps.map(p=>{const related=task.filter(t=>t.projeto===p.nome&&t.status!=='cancelada');const completed=related.filter(t=>t.status==='concluida').length;return row(p.nome,p.area+' · '+completed+'/'+related.length+' tarefas concluídas',badge(label(p.status),'neutral'))}));
 const routines=data.rotinas||[];
 if(!routines.length)empty('routines','Não há rotinas registradas.');
 else $('routines').replaceChildren(...routines.map(r=>row(r.nome,[label(r.frequencia),r.horario?.slice(0,5),label(r.origem)].filter(Boolean).join(' · '),badge(label(r.estado),r.estado==='planejada'?'wait':''))));
 const o=(data.oportunidades||[]).slice().sort((a,b)=>(a.prazo||'9999').localeCompare(b.prazo||'9999'));
 $('opportunityCount').textContent=o.length+' oportunidade(s)';
 if(!o.length)empty('opportunities','Nenhuma oportunidade sincronizada para o Supabase. As candidaturas do Notion ainda não foram importadas.');
 else $('opportunities').replaceChildren(...o.map(x=>row(x.titulo,[x.organizacao,label(x.tipo),x.prazo?'Prazo: '+fmtDate(x.prazo):'Sem prazo registrado'].filter(Boolean).join(' · '),badge(label(x.status),'neutral'))));
 const h=data.habitos||[];
 if(!h.length)empty('habits','Nenhum hábito registrado.');
 else $('habits').replaceChildren(...h.map(x=>row(x.nome,label(x.frequencia)+' · '+Number(x.minutos_registrados||0)+' min registrados nesta semana',badge(Number(x.dias_concluidos||0)+' dias'))));
}
function renderTasks(){
 const query=$('search').value.trim().toLocaleLowerCase('pt-BR'),area=$('areaFilter').value,status=$('statusFilter').value;
 const filtered=(data?.tarefas||[]).filter(x=>(!query||[x.titulo,x.area,x.projeto].some(v=>String(v||'').toLocaleLowerCase('pt-BR').includes(query)))&&(!area||x.area===area)&&(!status||x.status===status)).sort((a,b)=>a.prioridade-b.prioridade||(a.prazo||'9999').localeCompare(b.prazo||'9999'));
 const rows=filtered.map(x=>{const tr=el('tr');for(const v of [x.titulo,x.area,'P'+x.prioridade,label(x.status),fmtDate(x.prazo)])tr.append(el('td',v)); const actions=el('td',undefined,'task-actions'); const edit=el('button','Editar','secondary compact');edit.type='button';edit.disabled=saving;edit.setAttribute('aria-label','Editar tarefa: '+x.titulo);edit.addEventListener('click',()=>openEditor(x)); actions.append(edit);tr.append(actions);return tr});
 $('taskTable').replaceChildren(...rows);if(!rows.length){const tr=el('tr'),td=el('td','Nenhum resultado.');td.colSpan=6;tr.append(td);$('taskTable').append(tr)}
 $('taskCount').textContent=filtered.length+' tarefa(s) exibida(s)';
>>>>>>> origin/main
}
function clearFilters() {
  filter = 'all';
  page = 0;
  for (const id of ['areaFilter', 'statusFilter', 'agentFilter', 'search']) $(id).value = '';
  $('sort').value = 'prazo';
}
<<<<<<< HEAD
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
=======
function clearSession(msg=''){
 generation++;closeEditor();saving=false;$('newTask').disabled=false;$('reload').disabled=false;if(expiryTimer)clearTimeout(expiryTimer);expiryTimer=null;accessToken=null;data=null;expiresAt=0;demoMode=false;showTaskStatus('');$('opportunityCount').textContent='';for(const id of ['kpis','todayTasks','areas','projects','routines','opportunities','habits','taskTable'])$(id).replaceChildren();
 $('dashboard').hidden=true;$('login').hidden=false;$('logout').hidden=true;$('mode').textContent='Acesso protegido';$('loginError').textContent=msg;$('password').value='';$('signin').disabled=false;
}
async function loadData(){
 const g=generation;try{
  if(!accessToken||Date.now()>=expiresAt){clearSession('Sessão expirada. Entre novamente.');return}
  const authorized=await view('dashboard_acesso_web');if(g!==generation)return;if(authorized?.length!==1||authorized[0].permitido!==true){clearSession('Conta ainda não autorizada para este painel.');return}
  const [tarefas,projetos,rotinas,oportunidades,habitos,areas]=await Promise.all(['dashboard_tarefas_web','dashboard_projetos_web','dashboard_rotinas_web','dashboard_oportunidades_web','dashboard_habitos_web','dashboard_areas_web'].map(view));if(g!==generation)return;
  data={tarefas,projetos,rotinas,oportunidades,habitos,areas};setMode(false);render();$('updated').textContent='Atualizado em '+new Intl.DateTimeFormat('pt-BR',{timeZone:zone,hour:'2-digit',minute:'2-digit'}).format(new Date());
 }catch(e){if(g!==generation)return;clearSession('Não foi possível carregar o painel protegido. Verifique se a configuração do Supabase foi concluída e tente novamente.')}
>>>>>>> origin/main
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

function openLogin(message = '') {
  $('loginError').textContent = message;
  $('auth').showModal();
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
  $('signin').disabled = true;
  $('loginError').textContent = '';
  let session;
  try {
    const pending = api.login($('email').value.trim(), $('password').value);
    $('password').value = '';
    session = await pending;
    if (g !== generation) return;
    if (!session.access_token || !Number.isFinite(session.expires_in) || session.expires_in <= 0) throw new Error();
    const loaded = await api.load(session.access_token);
    if (g !== generation) return;
    data = loaded;
    token = session.access_token;
    lastUpdate = new Date();
    expiry = setTimeout(() => exitSession('Sessão expirada. Entre novamente.'), (session.expires_in - 1) * 1000);
    $('auth').close();
    $('toast').hidden = true;
    banner();
    navigate('overview');
  } catch (error) {
    if (g !== generation) return;
    $('loginError').textContent = error.status === 403 ? 'Conta ainda não autorizada para este painel.' :
      session ? 'Não foi possível carregar seus dados.' : 'Não foi possível entrar. Confira seu e-mail e sua senha.';
  } finally {
    if (session?.access_token && session.access_token !== token) api.logout(session.access_token).catch(() => {});
    if (g === generation) $('signin').disabled = false;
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
<<<<<<< HEAD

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
=======
$('logout').addEventListener('click',()=>{const old=accessToken;clearSession();if(old)request('/auth/v1/logout',{method:'POST',headers:{Authorization:'Bearer '+old}}).catch(()=>{});});
$('demo').addEventListener('click',()=>{clearSession();data=demoData();setMode(true);$('updated').textContent='Demonstração; nenhum dado pessoal.';render()});
$('reload').addEventListener('click',()=>{if(!saving){closeEditor();loadData();}});
for(const id of ['search','areaFilter','statusFilter'])$(id).addEventListener('input',renderTasks);


// Tarefas: somente gravação autorizada e cancelamento lógico (sem DELETE).
function showTaskStatus(message,error=false){
 const node=$('taskFeedback');
 node.textContent=message;
 node.classList.toggle('error',error);
}
function fillProject(selected=''){
 const area=$('taskArea').value;
 const allowed=(data?.projetos||[]).filter(p=>p.area_codigo===area);
 $('taskProject').replaceChildren(new Option('Sem projeto',''),...allowed.map(p=>new Option(p.nome,p.id)));
 if(allowed.some(p=>p.id===selected))$('taskProject').value=selected;
}
function openEditor(task=null){
 if(!data||saving)return;
 if(!demoMode&&(!accessToken||Date.now()>=expiresAt)){clearSession('Sessão expirada. Entre novamente.');return}
 editTarget=task||null;
 $('taskEditorForm').reset();
 $('taskEditorTitle').textContent=task?'Editar tarefa':'Nova tarefa';
 const choices=(data.areas||[]).slice().sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
 $('taskArea').replaceChildren(new Option('Selecione a área',''),...choices.map(a=>new Option(a.nome,a.codigo)));
 $('taskArea').value=task?.area_codigo||'';
 $('taskTitle').value=task?.titulo||'';
 $('taskPriority').value=String(task?.prioridade||2);
 $('taskStatus').value=task?.status||'pendente';
 $('taskDue').value=task?.prazo?.slice(0,10)||'';
 $('taskEstimate').value=task?.estimativa_min??'';
 $('taskAgent').value=task?.agente??'';
 fillProject(task?.projeto_id||'');
 $('taskSave').disabled=false;
 $('taskClose').disabled=false;
 $('taskEditorError').textContent='';
 showTaskStatus('');
 $('taskEditor').hidden=false;
 $('taskTitle').focus();
}
function closeEditor(){
 editTarget=null;
 $('taskEditor').hidden=true;
 $('taskEditorForm').reset();
 $('taskEditorError').textContent='';
 $('taskSave').disabled=false;
 $('taskClose').disabled=false;
}
$('newTask').addEventListener('click',()=>openEditor());
$('taskClose').addEventListener('click',()=>{if(!saving){closeEditor();$('newTask').focus();}});
$('taskArea').addEventListener('change',()=>fillProject());
$('taskEditorForm').addEventListener('submit',async e=>{
 e.preventDefault();
 if(!data||saving)return;
 const original=editTarget;
 const g=generation;
 try{
  const payload=taskPayload({titulo:$('taskTitle').value,area_codigo:$('taskArea').value,projeto_id:$('taskProject').value,prioridade:$('taskPriority').value,status:$('taskStatus').value,prazo:$('taskDue').value,estimativa_min:$('taskEstimate').value,agente:$('taskAgent').value},data.areas,data.projetos);
  if(!demoMode&&(!accessToken||Date.now()>=expiresAt)){clearSession('Sessão expirada. Entre novamente.');return}
  if(!demoMode&&original&&!original.atualizado_em)throw new Error('Tarefa sem versão. Atualize os dados antes de editar.');
  saving=true;$('taskSave').disabled=true;$('taskClose').disabled=true;$('newTask').disabled=true;$('reload').disabled=true;renderTasks();
  let saved;
  if(demoMode){saved=demoSave(payload,original,data.areas,data.projetos,today())}
  else{saved=normalizeSaved(await request('/rest/v1/rpc/dashboard_salvar_tarefa',{method:'POST',body:JSON.stringify({p_dados:payload,p_id:original?.id??null,p_versao:original?.atualizado_em??null})}));}
  if(g!==generation||!data)return;
  if(!saved?.id)throw new Error('Resposta inesperada. Atualize os dados antes de tentar novamente.');
  data.tarefas=original?data.tarefas.map(t=>t.id===original.id?saved:t):[...data.tarefas,saved];
  closeEditor();saving=false;render();
  showTaskStatus(demoMode?'Demonstração atualizada. Nenhum dado real foi gravado.':saved.status==='cancelada'?'Tarefa cancelada. O histórico permanece disponível.':'Tarefa salva no Supabase.');
  $('newTask').focus();
 }catch(err){
  if(g!==generation)return;
  const status=err?.status;
  const message=status===409?'A tarefa foi alterada em outra sessão. Atualize os dados e tente novamente.':status===401||status===403?'A conta não tem permissão ou a sessão venceu. Entre novamente.':status===400?'Confira os dados preenchidos e se o projeto pertence à área.':err instanceof TypeError||err?.name==='TimeoutError'?'Não foi possível confirmar a gravação. Atualize os dados antes de repetir.':status?'Não foi possível confirmar a gravação. Atualize os dados antes de repetir.':String(err.message||'Não foi possível salvar.');
  $('taskEditorError').textContent=message;
 }finally{
  if(g===generation){saving=false;$('taskSave').disabled=false;$('taskClose').disabled=false;$('newTask').disabled=false;$('reload').disabled=false;renderTasks();}
 }
});

>>>>>>> origin/main
