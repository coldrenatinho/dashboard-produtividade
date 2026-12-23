-- EXECUTAR SOMENTE NO SQL EDITOR DO PROJETO, APÓS IDENTIFICAR O UUID DO
-- USUÁRIO CONFIRMADO DO PROPRIETÁRIO EM AUTHENTICATION > USERS.
-- Substitua UUID_DO_PROPRIETARIO_VERIFICADO pelo UUID real; não publique senha nem e-mail.
-- Uma transação falha integralmente se o proprietário não estiver confirmado.

begin;
create table automacoes.dashboard_usuarios (
  usuario_id uuid primary key references auth.users(id) on delete cascade
);
alter table automacoes.dashboard_usuarios enable row level security;
revoke all on automacoes.dashboard_usuarios from public, anon, authenticated, service_role;
do $$
declare owner_id uuid := 'UUID_DO_PROPRIETARIO_VERIFICADO'::uuid;
begin
  if not exists (
      select 1 from auth.users u
      where u.id=owner_id and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous,false)
  ) then raise exception 'O usuário proprietário deve estar confirmado e não ser anônimo'; end if;
  insert into automacoes.dashboard_usuarios (usuario_id) values (owner_id);
end $$;
grant usage on schema automacoes to authenticated;
grant select(usuario_id) on automacoes.dashboard_usuarios to authenticated;
create policy dashboard_proprio_acesso on automacoes.dashboard_usuarios
  for select to authenticated using (usuario_id=(select auth.uid()));

-- Cada policy usa a lista de UUIDs verificados, nunca metadados editáveis nem e-mails enviados pelo navegador.
do $$
declare t text;
begin
foreach t in array array['tarefas','areas','projetos','rotinas','oportunidades','habitos','registros_habitos']
loop
  execute format('create policy dashboard_leitura_proprietario on automacoes.%I for select to authenticated using (exists (select 1 from automacoes.dashboard_usuarios du where du.usuario_id=(select auth.uid())))',t);
end loop;
end $$;

-- Privilégios restritos às colunas usadas no painel, não a chaves externas, conteúdo financeiro, tokens ou observações.
grant select(id,titulo,area,projeto_id,prioridade,status,prazo,estimativa_min) on automacoes.tarefas to authenticated;
grant select(codigo,nome) on automacoes.areas to authenticated;
grant select(id,nome,area,status) on automacoes.projetos to authenticated;
grant select(nome,area,frequencia,horario,origem,estado) on automacoes.rotinas to authenticated;
grant select(titulo,organizacao,tipo,status,prazo) on automacoes.oportunidades to authenticated;
grant select(id,nome,frequencia,ativo) on automacoes.habitos to authenticated;
grant select(habito_id,dia,concluido,minutos) on automacoes.registros_habitos to authenticated;

create view public.dashboard_acesso_web with (security_invoker=true) as
select exists (select 1 from automacoes.dashboard_usuarios where usuario_id=(select auth.uid())) as permitido;
create view public.dashboard_tarefas_web with (security_invoker=true) as
select t.id,t.titulo,a.nome as area,p.nome as projeto,t.prioridade,t.status,t.prazo,t.estimativa_min,
 case when t.status in ('concluida','cancelada','aguardando') then t.status
 when t.prazo is null then 'sem_prazo'
 when t.prazo<(now() at time zone 'America/Cuiaba')::date then 'atrasada'
 when t.prazo=(now() at time zone 'America/Cuiaba')::date then 'hoje' else 'futura' end as situacao_prazo
from automacoes.tarefas t join automacoes.areas a on t.area=a.codigo left join automacoes.projetos p on t.projeto_id=p.id;
create view public.dashboard_projetos_web with (security_invoker=true) as
select p.nome,a.nome as area,p.status
from automacoes.projetos p join automacoes.areas a on p.area=a.codigo;
create view public.dashboard_rotinas_web with (security_invoker=true) as
select r.nome,a.nome as area,r.frequencia,r.horario,r.origem,r.estado
from automacoes.rotinas r join automacoes.areas a on r.area=a.codigo;
create view public.dashboard_oportunidades_web with (security_invoker=true) as
select titulo,organizacao,tipo,status,prazo from automacoes.oportunidades;
create view public.dashboard_habitos_web with (security_invoker=true) as
select h.nome,h.frequencia,count(r.dia) filter(where r.concluido) as dias_concluidos,
 coalesce(sum(r.minutos) filter(where r.concluido),0) as minutos_registrados
from automacoes.habitos h left join automacoes.registros_habitos r on r.habito_id=h.id
 and r.dia>=date_trunc('week',now() at time zone 'America/Cuiaba')::date
 and r.dia<date_trunc('week',now() at time zone 'America/Cuiaba')::date+7
where h.ativo group by h.id,h.nome,h.frequencia;

revoke all on public.dashboard_acesso_web, public.dashboard_tarefas_web, public.dashboard_projetos_web,
 public.dashboard_rotinas_web, public.dashboard_oportunidades_web, public.dashboard_habitos_web
 from public, anon, authenticated, service_role;
grant select on public.dashboard_acesso_web, public.dashboard_tarefas_web, public.dashboard_projetos_web,
 public.dashboard_rotinas_web, public.dashboard_oportunidades_web, public.dashboard_habitos_web to authenticated;
commit;

-- Teste com uma sessão autenticada autorizada e uma segunda conta não autorizada:
-- acesso autorizado: permitido=true; tarefas visíveis.
-- acesso autenticado não autorizado: permitido=false; nenhuma linha; não há INSERT, UPDATE ou DELETE.
-- acesso anônimo: deve receber 401/403, sem dados.
