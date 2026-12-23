-- Requer o esquema automacoes e o acesso de leitura de setup/ativar_acesso.sql.
-- A atribuição identifica a fila de trabalho. Ela não concede acesso ao agente.
alter table automacoes.tarefas add column agente text
  check (char_length(agente) between 1 and 80 and agente ~ '[^[:space:]]');

-- now() sozinho se repete na mesma transação. A versão deve mudar em cada gravação.
create or replace function automacoes.registrar_atualizacao_tarefa()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.atualizado_em := greatest(clock_timestamp(), old.atualizado_em + interval '1 microsecond');
  end if;
  if new.status = 'concluida' then
    if new.concluida_em is null and (tg_op = 'INSERT' or old.status <> 'concluida') then
      new.concluida_em := new.atualizado_em;
    end if;
  elsif tg_op = 'UPDATE' then
    new.concluida_em := null;
  end if;
  return new;
end $$;

create or replace trigger tarefas_atualizacao before insert or update on automacoes.tarefas
  for each row execute function automacoes.registrar_atualizacao_tarefa();

grant select (agente, atualizado_em) on automacoes.tarefas to authenticated;
grant insert (titulo, area, projeto_id, prioridade, status, prazo, estimativa_min, agente),
      update (titulo, area, projeto_id, prioridade, status, prazo, estimativa_min, agente)
  on automacoes.tarefas to authenticated;

create policy dashboard_criar_tarefa on automacoes.tarefas
  for insert to authenticated
  with check (exists (
    select 1 from automacoes.dashboard_usuarios where usuario_id = (select auth.uid())
  ));
create policy dashboard_editar_tarefa on automacoes.tarefas
  for update to authenticated
  using (exists (
    select 1 from automacoes.dashboard_usuarios where usuario_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from automacoes.dashboard_usuarios where usuario_id = (select auth.uid())
  ));

-- Um token OAuth inclui client_id. Só a sessão direta do painel pode consultar
-- as oportunidades e os hábitos, mesmo que o usuário do agente seja o dono.
create policy dashboard_sessao_direta on automacoes.oportunidades
  as restrictive for select to authenticated using ((select auth.jwt()->>'client_id') is null);
create policy dashboard_sessao_direta on automacoes.habitos
  as restrictive for select to authenticated using ((select auth.jwt()->>'client_id') is null);
create policy dashboard_sessao_direta on automacoes.registros_habitos
  as restrictive for select to authenticated using ((select auth.jwt()->>'client_id') is null);

create view public.dashboard_areas_web with (security_invoker = true) as
  select codigo, nome from automacoes.areas;
revoke all on public.dashboard_areas_web from public, anon, authenticated, service_role;
grant select on public.dashboard_areas_web to authenticated;

create or replace view public.dashboard_projetos_web with (security_invoker = true) as
  select p.nome, a.nome as area, p.status, p.id, p.area as area_codigo
  from automacoes.projetos p join automacoes.areas a on p.area = a.codigo;

create or replace view public.dashboard_tarefas_web with (security_invoker = true) as
  select t.id, t.titulo, a.nome as area, p.nome as projeto, t.prioridade, t.status,
    t.prazo, t.estimativa_min,
    case when t.status in ('concluida', 'cancelada', 'aguardando') then t.status
         when t.prazo is null then 'sem_prazo'
         when t.prazo < (now() at time zone 'America/Cuiaba')::date then 'atrasada'
         when t.prazo = (now() at time zone 'America/Cuiaba')::date then 'hoje'
         else 'futura' end as situacao_prazo,
    t.area as area_codigo, t.projeto_id, t.agente, t.atualizado_em
  from automacoes.tarefas t
  join automacoes.areas a on t.area = a.codigo
  left join automacoes.projetos p on t.projeto_id = p.id;

-- Campos omitidos são preservados na edição. Um null explícito limpa um campo opcional.
create function public.dashboard_salvar_tarefa(
  p_dados jsonb, p_id uuid default null, p_versao timestamptz default null
) returns public.dashboard_tarefas_web
language plpgsql security invoker set search_path = '' as $$
declare
  tarefa public.dashboard_tarefas_web;
  salvo uuid;
begin
  if not exists (select 1 from public.dashboard_acesso_web where permitido) then
    raise exception 'Conta sem acesso ao painel.' using errcode = '42501';
  end if;
  if (p_id is null) <> (p_versao is null) then
    raise exception 'Informe ID e versão juntos para editar.' using errcode = '22023';
  end if;
  if p_dados is null or jsonb_typeof(p_dados) <> 'object' or p_dados = '{}'::jsonb then
    raise exception 'Informe os campos da tarefa.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_each(p_dados) as campo(chave, valor)
    where not case
      when chave in ('titulo', 'area_codigo', 'status') then jsonb_typeof(valor) = 'string'
      when chave in ('agente', 'projeto_id', 'prazo') then jsonb_typeof(valor) in ('string', 'null')
      when chave = 'prioridade' then jsonb_typeof(valor) = 'number'
      when chave = 'estimativa_min' then jsonb_typeof(valor) in ('number', 'null')
      else false
    end
  ) or (p_dados->>'prazo') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'Campo ou formato inválido.' using errcode = '22023';
  end if;

  if p_id is null then
    tarefa.status := 'pendente';
    tarefa.prioridade := 2;
  else
    select * into tarefa from public.dashboard_tarefas_web
      where id = p_id and atualizado_em = p_versao;
    if not found then
      raise exception 'Tarefa desatualizada. Recarregue antes de editar.' using errcode = 'PT409';
    end if;
  end if;

  tarefa := jsonb_populate_record(tarefa, p_dados);
  tarefa.titulo := btrim(tarefa.titulo);
  tarefa.agente := nullif(btrim(tarefa.agente), '');
  if tarefa.titulo is null or tarefa.titulo !~ '[^[:space:]]' or tarefa.area_codigo is null
     or tarefa.estimativa_min not between 1 and 10080 then
    raise exception 'Dados inválidos.' using errcode = '22023';
  end if;

  -- As restrições existentes validam título, prioridade, status e o par projeto/área.
  if p_id is null then
    insert into automacoes.tarefas
      (titulo, area, projeto_id, prioridade, status, prazo, estimativa_min, agente)
    values
      (tarefa.titulo, tarefa.area_codigo, tarefa.projeto_id, tarefa.prioridade,
       tarefa.status, tarefa.prazo, tarefa.estimativa_min, tarefa.agente)
    returning id into salvo;
  else
    -- Conferir de novo no UPDATE cobre uma alteração concorrente depois do SELECT.
    update automacoes.tarefas
       set titulo = tarefa.titulo, area = tarefa.area_codigo, projeto_id = tarefa.projeto_id,
           prioridade = tarefa.prioridade, status = tarefa.status, prazo = tarefa.prazo,
           estimativa_min = tarefa.estimativa_min, agente = tarefa.agente
     where id = p_id and atualizado_em = p_versao
     returning id into salvo;
    if not found then
      raise exception 'Tarefa desatualizada. Recarregue antes de editar.' using errcode = 'PT409';
    end if;
  end if;
  select * into strict tarefa from public.dashboard_tarefas_web where id = salvo;
  return tarefa;
exception
  when data_exception or integrity_constraint_violation then
    raise exception 'Confira os campos da tarefa e a área do projeto.' using errcode = '22023';
end $$;

revoke all on function public.dashboard_salvar_tarefa(jsonb, uuid, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.dashboard_salvar_tarefa(jsonb, uuid, timestamptz) to authenticated;
