import {CONFIG} from './config.js';
const $ = id => document.getElementById(id);
const statuses = {pendente:'Pendente',em_andamento:'Em andamento',aguardando:'Aguardando',concluida:'Concluída',cancelada:'Cancelada'};
const zone = 'America/Cuiaba';
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
let accessToken=null, demoMode=false, data=null, expiresAt=0, expiryTimer=null, generation=0;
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
 return {tarefas:[
  {id:'demo1',titulo:'Revisar atividade de laboratório',area:'Estudos',projeto:'Aprendizado',prioridade:1,status:'pendente',prazo:today(),estimativa_min:45,situacao_prazo:'hoje'},
  {id:'demo2',titulo:'Organizar próximos passos',area:'Projetos',projeto:'Planejamento',prioridade:1,status:'em_andamento',prazo:today(),estimativa_min:20,situacao_prazo:'hoje'},
  {id:'demo3',titulo:'Aguardar retorno de uma proposta',area:'Carreira',projeto:'Planejamento',prioridade:2,status:'aguardando',prazo:null},
  {id:'demo4',titulo:'Criar ambiente de teste',area:'Automações',projeto:'Laboratório',prioridade:2,status:'concluida',prazo:null}],
  projetos:[{nome:'Aprendizado',area:'Estudos',status:'ativo'},{nome:'Planejamento',area:'Projetos',status:'ativo'},{nome:'Laboratório',area:'Automações',status:'ativo'}],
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
 const o=data.oportunidades||[];
 if(!o.length)empty('opportunities','Nenhuma oportunidade sincronizada para o Supabase. As candidaturas do Notion ainda não foram importadas.');
 else $('opportunities').replaceChildren(...o.map(x=>row(x.titulo,x.organizacao+' · '+label(x.tipo),badge(label(x.status),'neutral'))));
 const h=data.habitos||[];
 if(!h.length)empty('habits','Nenhum hábito registrado.');
 else $('habits').replaceChildren(...h.map(x=>row(x.nome,label(x.frequencia)+' · '+Number(x.minutos_registrados||0)+' min registrados nesta semana',badge(Number(x.dias_concluidos||0)+' dias'))));
}
function renderTasks(){
 const query=$('search').value.trim().toLocaleLowerCase('pt-BR'),area=$('areaFilter').value,status=$('statusFilter').value;
 const filtered=(data?.tarefas||[]).filter(x=>(!query||[x.titulo,x.area,x.projeto].some(v=>String(v||'').toLocaleLowerCase('pt-BR').includes(query)))&&(!area||x.area===area)&&(!status||x.status===status)).sort((a,b)=>a.prioridade-b.prioridade||(a.prazo||'9999').localeCompare(b.prazo||'9999'));
 const rows=filtered.map(x=>{const tr=el('tr');for(const v of [x.titulo,x.area,'P'+x.prioridade,label(x.status),fmtDate(x.prazo)])tr.append(el('td',v));return tr});
 $('taskTable').replaceChildren(...rows);if(!rows.length){const tr=el('tr'),td=el('td','Nenhum resultado.');td.colSpan=5;tr.append(td);$('taskTable').append(tr)}
 $('taskCount').textContent=filtered.length+' tarefa(s) exibida(s)';
}
function setMode(demo){
 demoMode=demo;$('login').hidden=true;$('dashboard').hidden=false;$('logout').hidden=false;
 $('mode').textContent=demo?'Demonstração':'Sessão autenticada';$('banner').hidden=!demo;
 if(demo)$('banner').textContent='Dados fictícios. Nenhuma informação pessoal foi carregada.';
 $('reload').hidden=demo;
}
function clearSession(msg=''){
 generation++;if(expiryTimer)clearTimeout(expiryTimer);expiryTimer=null;accessToken=null;data=null;expiresAt=0;demoMode=false;for(const id of ['kpis','todayTasks','areas','projects','routines','opportunities','habits','taskTable'])$(id).replaceChildren();
 $('dashboard').hidden=true;$('login').hidden=false;$('logout').hidden=true;$('mode').textContent='Acesso protegido';$('loginError').textContent=msg;$('password').value='';$('signin').disabled=false;
}
async function loadData(){
 const g=generation;try{
  if(!accessToken||Date.now()>=expiresAt){clearSession('Sessão expirada. Entre novamente.');return}
  const authorized=await view('dashboard_acesso_web');if(g!==generation)return;if(authorized?.length!==1||authorized[0].permitido!==true){clearSession('Conta ainda não autorizada para este painel.');return}
  const [tarefas,projetos,rotinas,oportunidades,habitos]=await Promise.all(['dashboard_tarefas_web','dashboard_projetos_web','dashboard_rotinas_web','dashboard_oportunidades_web','dashboard_habitos_web'].map(view));if(g!==generation)return;
  data={tarefas,projetos,rotinas,oportunidades,habitos};setMode(false);render();$('updated').textContent='Atualizado em '+new Intl.DateTimeFormat('pt-BR',{timeZone:zone,hour:'2-digit',minute:'2-digit'}).format(new Date());
 }catch(e){if(g!==generation)return;clearSession('Não foi possível carregar o painel protegido. Verifique se a configuração do Supabase foi concluída e tente novamente.')}
}
$('loginForm').addEventListener('submit',async e=>{
 e.preventDefault();$('signin').disabled=true;$('loginError').textContent='';const g=++generation;
 const email=$('email').value.trim(),password=$('password').value;$('password').value='';
 try{
 const auth=await request('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})});if(g!==generation)return;if(!auth?.access_token||!Number.isFinite(Number(auth.expires_in)))throw Error('Sessão inválida');
 accessToken=auth.access_token;expiresAt=Date.now()+Number(auth.expires_in)*1000;
 expiryTimer=setTimeout(()=>clearSession('Sessão expirada. Entre novamente.'),Math.max(0,expiresAt-Date.now()-1000));
 await loadData();
 }catch(e){if(g===generation)clearSession('Não foi possível autenticar. Confira as credenciais da conta específica do painel.')}
 finally{$('signin').disabled=false}
});
$('logout').addEventListener('click',()=>{const old=accessToken;clearSession();if(old)request('/auth/v1/logout',{method:'POST',headers:{Authorization:'Bearer '+old}}).catch(()=>{});});
$('demo').addEventListener('click',()=>{clearSession();data=demoData();setMode(true);$('updated').textContent='Demonstração; nenhum dado pessoal.';render()});
$('reload').addEventListener('click',loadData);
for(const id of ['search','areaFilter','statusFilter'])$(id).addEventListener('input',renderTasks);
