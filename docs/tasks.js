const VALID_STATES = new Set(['pendente','em_andamento','aguardando','concluida','cancelada']);
export function taskPayload(fields, areas = [], projects = []) {
 const titulo=String(fields.titulo??'').trim();
 const area_codigo=String(fields.area_codigo??'');
 const projeto_id=fields.projeto_id?String(fields.projeto_id):null;
 const prioridade=Number(fields.prioridade);
 const status=String(fields.status??'');
 const prazo=fields.prazo?String(fields.prazo):null;
 const estimativa_min=fields.estimativa_min===''||fields.estimativa_min===null||fields.estimativa_min===undefined?null:Number(fields.estimativa_min);
 const agente=String(fields.agente??'').trim()||null;
 if(!titulo||titulo.length>180)throw new Error('Informe um título entre 1 e 180 caracteres.');
 if(!areas.some(a=>a.codigo===area_codigo))throw new Error('Selecione uma área válida.');
 if(projeto_id!==null&&!projects.some(p=>p.id===projeto_id&&p.area_codigo===area_codigo))throw new Error('O projeto precisa pertencer à área selecionada.');
 if(!Number.isInteger(prioridade)||prioridade<1||prioridade>3)throw new Error('Prioridade inválida.');
 if(!VALID_STATES.has(status))throw new Error('Status inválido.');
 if(prazo!==null){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(prazo)||!Number.isFinite(Date.parse(prazo))||new Date(prazo).toISOString().slice(0,10)!==prazo)throw new Error('Prazo inválido.');
 }
 if(estimativa_min!==null&&(!Number.isInteger(estimativa_min)||estimativa_min<1||estimativa_min>10080))throw new Error('Estimativa: informe entre 1 e 10.080 minutos.');
 if(agente!==null&&agente.length>80)throw new Error('Responsável: até 80 caracteres.');
 return {titulo,area_codigo,projeto_id,prioridade,status,prazo,estimativa_min,agente};
}
export function statusOf(status,prazo,today) {
 if(status==='concluida'||status==='cancelada')return status;
 if(!prazo)return 'sem_prazo';
 return prazo<today?'atrasada':prazo===today?'hoje':'futura';
}
export function demoSave(payload, original, areas, projects,today) {
 return { ...payload, id:original?.id??'demo-'+crypto.randomUUID(),
 area:areas.find(a=>a.codigo===payload.area_codigo)?.nome??payload.area_codigo,
 projeto:projects.find(p=>p.id===payload.projeto_id)?.nome??null,
 atualizado_em:new Date().toISOString(),situacao_prazo:statusOf(payload.status,payload.prazo,today)};
}
export function normalizeSaved(response) {
 const row=Array.isArray(response)?response.length===1?response[0]:null:response;
 if(!row||typeof row.id!=='string'||typeof row.atualizado_em!=='string')return null;
 return row;
}

