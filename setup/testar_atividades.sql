-- Execute o arquivo inteiro, como administrador, após a migração de atividades.
-- Requer uma conta autorizada e ao menos uma área. Nenhuma tarefa real é editada.
begin;
do $$
declare
  dono uuid;
  area_teste text;
  projeto_teste uuid;
  original public.dashboard_tarefas_web;
  editada public.dashboard_tarefas_web;
  invalido jsonb;
begin
  select usuario_id into strict dono from automacoes.dashboard_usuarios limit 1;
  if has_function_privilege('anon', 'public.dashboard_salvar_tarefa(jsonb,uuid,timestamptz)', 'execute')
     or has_table_privilege('anon', 'public.dashboard_areas_web', 'select')
     or has_table_privilege('authenticated', 'automacoes.tarefas', 'delete')
     or has_column_privilege('authenticated', 'automacoes.tarefas', 'chave_externa', 'update')
     or has_column_privilege('authenticated', 'automacoes.tarefas', 'atualizado_em', 'update') then
    raise exception 'Privilégios excessivos.';
  end if;

  perform set_config('request.jwt.claim.sub', dono::text, true);
  set local role authenticated;
  select a.codigo, p.id into strict area_teste, projeto_teste
  from public.dashboard_areas_web a left join public.dashboard_projetos_web p on p.area_codigo = a.codigo
  order by p.id nulls last limit 1;
  original := public.dashboard_salvar_tarefa(jsonb_build_object(
    'titulo', 'Teste transacional', 'area_codigo', area_teste, 'projeto_id', projeto_teste,
    'agente', 'Dot de teste', 'prazo', '2026-10-04', 'estimativa_min', 15, 'status', 'concluida'
  ));
  if original.id is null or original.prioridade <> 2 or original.agente is distinct from 'Dot de teste'
     or original.projeto_id is distinct from projeto_teste then
    raise exception 'Falha ao criar a tarefa.';
  end if;
  reset role;
  if not exists (select 1 from automacoes.tarefas where id = original.id and concluida_em is not null) then
    raise exception 'Data de conclusão ausente.';
  end if;
  set local role authenticated;
  editada := public.dashboard_salvar_tarefa(
    '{"status":"em_andamento","agente":null,"prazo":null}', original.id, original.atualizado_em
  );
  if editada.agente is not null or editada.prazo is not null or editada.status <> 'em_andamento'
     or editada.atualizado_em <= original.atualizado_em or editada.titulo <> original.titulo
     or editada.estimativa_min <> 15 or editada.projeto_id is distinct from projeto_teste then
    raise exception 'Falha na atualização parcial ou na versão.';
  end if;
  reset role;
  if exists (select 1 from automacoes.tarefas where id = original.id and concluida_em is not null) then
    raise exception 'Data de conclusão permaneceu após a reabertura.';
  end if;
  set local role authenticated;
  begin
    perform public.dashboard_salvar_tarefa('{"prioridade":3}', original.id, original.atualizado_em);
    raise exception 'Versão desatualizada aceita.';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.dashboard_salvar_tarefa('{"prioridade":3}', original.id);
    raise exception 'Edição sem versão aceita.';
  exception when sqlstate '22023' then null;
  end;
  for invalido in select value from jsonb_array_elements('[
    {}, {"titulo":null}, {"titulo":"  "}, {"status":"invalido"}, {"chave_externa":"x"},
    {"prioridade":0}, {"estimativa_min":10081}, {"prazo":"2026-02-30"}, {"agente":[]}
  ]') loop
    begin
      perform public.dashboard_salvar_tarefa(invalido, editada.id, editada.atualizado_em);
      raise exception 'Dados inválidos aceitos.';
    exception when sqlstate '22023' then null;
    end;
  end loop;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', dono, 'client_id', 'teste')::text, true);
  if not exists (select 1 from public.dashboard_tarefas_web where id = original.id)
     or exists (select 1 from public.dashboard_habitos_web)
     or exists (select 1 from public.dashboard_oportunidades_web)
     or exists (select 1 from automacoes.registros_habitos) then
    raise exception 'Falha no isolamento da sessão OAuth.';
  end if;
  perform set_config('request.jwt.claims', '{}', true);
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  if exists (select 1 from public.dashboard_tarefas_web)
     or exists (select 1 from public.dashboard_areas_web) then
    raise exception 'Leitura por conta externa.';
  end if;
  begin
    perform public.dashboard_salvar_tarefa(jsonb_build_object('titulo', 'Teste', 'area_codigo', area_teste));
    raise exception 'RPC aceita por conta externa.';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into automacoes.tarefas (titulo, area) values ('Teste', area_teste);
    raise exception 'Inserção direta aceita por conta externa.';
  exception when insufficient_privilege then null;
  end;
  update automacoes.tarefas set titulo = 'Teste' where id = original.id;
  if found then raise exception 'Edição aceita por conta externa.'; end if;
  reset role;
end $$;
select 'OK' as teste_atividades;
rollback;
