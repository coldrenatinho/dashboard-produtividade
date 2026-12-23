import test from 'node:test';
import assert from 'node:assert/strict';
import {taskPayload,demoSave,normalizeSaved,statusOf} from '../docs/tasks.js';
const areas=[{codigo:'a',nome:'Área A'},{codigo:'b',nome:'Área B'}];
const projects=[{id:'p',area_codigo:'a',nome:'Projeto A'}];
const input={titulo:'  Teste  ',area_codigo:'a',projeto_id:'p',prioridade:'1',status:'pendente',prazo:'2026-12-24',estimativa_min:'30',agente:'  Renato  '};
test('serialização sem chaves externas ou valores inválidos',()=>{
 assert.deepEqual(taskPayload({...input,extra:true},areas,projects),{titulo:'Teste',area_codigo:'a',projeto_id:'p',prioridade:1,status:'pendente',prazo:'2026-12-24',estimativa_min:30,agente:'Renato'});
});
test('campos opcionais vazios viram null',()=>{
 assert.deepEqual(taskPayload({...input,projeto_id:'',prazo:'',estimativa_min:'',agente:''},areas,projects),{titulo:'Teste',area_codigo:'a',projeto_id:null,prioridade:1,status:'pendente',prazo:null,estimativa_min:null,agente:null});
});
test('rejeita entradas inválidas e par área/projeto incorreto',()=>{
 for(const patch of [{titulo:' '},{area_codigo:'x'},{area_codigo:'b'},{prioridade:'7'},{status:'excluida'},{prazo:'2026-02-30'},{estimativa_min:'2.5'},{estimativa_min:'10081'}])assert.throws(()=>taskPayload({...input,...patch},areas,projects));
});
test('demo cria, edita, cancela sem excluir; original permanece intacto',()=>{
 const created=demoSave(taskPayload(input,areas,projects),null,areas,projects,'2026-12-23');
 assert.ok(created.id.startsWith('demo-'));
 const edited=demoSave(taskPayload({...input,titulo:'Atualizada'},areas,projects),created,areas,projects,'2026-12-23');
 assert.equal(edited.id,created.id);assert.equal(edited.titulo,'Atualizada');assert.equal(created.titulo,'Teste');
 const cancelled=demoSave(taskPayload({...input,status:'cancelada'},areas,projects),edited,areas,projects,'2026-12-23');
 assert.equal(cancelled.id,created.id);assert.equal(cancelled.status,'cancelada');assert.equal(cancelled.situacao_prazo,'cancelada');
});
test('situação prazo e retorno PostgREST',()=>{
 assert.equal(statusOf('pendente','2026-12-23','2026-12-23'),'hoje');
 assert.equal(statusOf('pendente','2026-12-22','2026-12-23'),'atrasada');
 assert.equal(statusOf('pendente',null,'2026-12-23'),'sem_prazo');
 const row={id:'i',atualizado_em:'2026-12-23T20:00:00Z'};assert.equal(normalizeSaved(row),row);assert.equal(normalizeSaved([row]),row);assert.equal(normalizeSaved([]),null);assert.equal(normalizeSaved([row,row]),null);
});
