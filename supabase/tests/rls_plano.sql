-- Teste do plano de tratamento (rodar num banco de teste novo, depois das migrações).
-- A = dona e dentista, B = recepção, C = outro consultório, D = admin que não é dentista.
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(p uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'email', p_email)::text, false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.expect_error(p_sql text, p_code text, p_label text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like '%' || p_code || '%' then raise exception 'FALHOU: % (erro inesperado: %)', p_label, sqlerrm; end if;
    raise notice 'OK %', p_label; return;
  end;
  raise exception 'FALHOU: % deveria dar erro', p_label;
end $$;
create or replace function pg_temp.expect_count(p_sql text, p_n int, p_label text) returns void language plpgsql as $$
declare n int; begin execute p_sql into n;
  if n <> p_n then raise exception 'FALHOU: % (esperado %, veio %)', p_label, p_n, n; end if;
  raise notice 'OK %', p_label; end $$;

\set a '00000000-0000-0000-0000-00000000000a'
\set b '00000000-0000-0000-0000-00000000000b'
\set c '00000000-0000-0000-0000-00000000000c'
\set d '00000000-0000-0000-0000-00000000000d'

select pg_temp.as_user(:'c', 'outro@x.com');
select public.create_clinic('Plano 2', 'Dr. Carlos') as c2 \gset
insert into dentists (clinic_id, full_name, user_id, cro, cro_uf) values (:'c2', 'Dr. Carlos', :'c', '222', 'RJ') returning id as dx \gset
insert into patients (clinic_id, full_name) values (:'c2', 'De outro') returning id as px \gset
reset role;

select pg_temp.as_user(:'a', 'dono@x.com');
select public.create_clinic('Plano 1', 'Dra. Ana') as c1 \gset
delete from holidays;
insert into dentists (clinic_id, full_name, user_id, cro, cro_uf) values (:'c1', 'Dra. Ana', :'a', '12345', 'SP') returning id as d1 \gset
insert into dentists (clinic_id, full_name) values (:'c1', 'Dr. Davi') returning id as d2 \gset
insert into patients (clinic_id, full_name) values (:'c1', 'Maria') returning id as p1 \gset
insert into patients (clinic_id, full_name) values (:'c1', 'Pedro') returning id as p2 \gset
reset role;
insert into clinic_members (clinic_id, user_id, role, full_name, email) values
  (:'c1', :'b', 'reception', 'Bia', 'recep@x.com'), (:'c1', :'d', 'admin', 'Davi', 'admin@x.com');

-- Tabela de valores
select pg_temp.as_user(:'d', 'admin@x.com');
select pg_temp.expect_count('select count(*) from clinic_procedures', 7, 'consultório novo já vem com a lista de procedimentos');
update clinic_procedures set price_cents = 20000 where name = 'Restauração';
update clinic_procedures set price_cents = 90000 where name = 'Canal';
update clinic_procedures set price_cents = 15000 where name = 'Limpeza';
select id as rest from clinic_procedures where name = 'Restauração' \gset
select id as canal from clinic_procedures where name = 'Canal' \gset
select id as limp from clinic_procedures where name = 'Limpeza' \gset
select pg_temp.expect_count($q$select count(*) from clinic_procedures where (name, treatment) in (('Restauração','restoration'),('Canal','root_canal'),('Extração','extraction'))$q$, 3, 'procedimentos ligados ao odontograma');
select pg_temp.expect_error(format($q$insert into clinic_procedures (clinic_id,name) values (%L,' canal ')$q$, :'c1'), 'clinic_procedures_name_key', 'não repete procedimento');
reset role;
select pg_temp.as_user(:'b', 'recep@x.com');
select pg_temp.expect_count('select count(*) from clinic_procedures', 7, 'recepção vê a tabela');
select pg_temp.expect_count($q$with x as (update clinic_procedures set price_cents = 1 returning 1) select count(*) from x$q$, 0, 'recepção não altera valores');
reset role;

-- Montagem
select jsonb_build_array(
  jsonb_build_object('procedure_id', :'canal', 'tooth', 36, 'points', '[]'::jsonb, 'sessions', 2, 'price_cents', 90000, 'dentist_id', :'d2'),
  jsonb_build_object('procedure_id', :'rest', 'tooth', 36, 'points', '["O","M"]'::jsonb, 'sessions', 1, 'price_cents', 20000),
  jsonb_build_object('procedure_id', :'limp', 'tooth', null, 'sessions', 1, 'price_cents', 15000)) as itens \gset
select format('select public.save_treatment_plan(null,%L,%L,%L,5000,%L)', :'p1', :'d1', :'itens', 'obs secreta') as salva \gset
select pg_temp.as_user(:'b', 'recep@x.com');
select pg_temp.expect_error(:'salva', 'not_allowed', 'recepção não monta plano');
reset role;
select pg_temp.as_user(:'d', 'admin@x.com');
select pg_temp.expect_error(:'salva', 'not_allowed', 'admin que não é dentista não monta plano');
reset role;
select pg_temp.as_user(:'c', 'outro@x.com');
select pg_temp.expect_error(format('select public.save_treatment_plan(null,%L,%L,%L,0,null)', :'p1', :'dx', :'itens'), 'not_allowed', 'outro consultório não monta plano');
select pg_temp.expect_error(format('select public.save_treatment_plan(null,%L,%L,%L,0,null)', :'px', :'dx', :'itens'), 'procedimento_removido', 'não usa procedimento de outro consultório');
reset role;
select pg_temp.as_user(:'a', 'dono@x.com');
select pg_temp.expect_error(format('select public.save_treatment_plan(null,%L,%L,%L,0,null)', :'p1', :'d1', '[]'), 'plano_vazio', 'plano vazio recusado');
select pg_temp.expect_error(format('select public.save_treatment_plan(null,%L,%L,%L,999999,null)', :'p1', :'d1', :'itens'), 'desconto_invalido', 'desconto maior que o total recusado');
select pg_temp.expect_error(format('select public.save_treatment_plan(null,%L,%L,%L,0,null)', :'p1', :'d1', (:'itens'::jsonb #- '{0,price_cents}')::text), 'plano_sem_valor', 'etapa sem valor recusada');
select pg_temp.expect_error(format('select public.save_treatment_plan(null,%L,%L,%L,0,null)', :'p1', :'d1', (:'itens'::jsonb #- '{1,points}')::text), 'plano_sem_pontos', 'restauração exige os pontos do dente');
select pg_temp.expect_error(format('select public.save_treatment_plan(null,%L,%L,%L,0,null)', :'p1', :'d1', jsonb_set(:'itens', '{0,tooth}', '99')::text), 'plano_invalido', 'dente inexistente recusado');
:salva as plano \gset
select id as i1 from treatment_plan_items where position = 1 \gset
select id as i2 from treatment_plan_items where position = 2 \gset
select id as i3 from treatment_plan_items where position = 3 \gset
update clinic_procedures set price_cents = 99900 where name = 'Canal';
select pg_temp.expect_count('select sum(price_cents)::int from treatment_plan_items', 125000, 'reajuste da tabela não muda o plano montado');
select pg_temp.expect_error('update treatment_plan_items set price_cents = 1', 'permission denied', 'etapa não é alterada fora das funções');
select pg_temp.expect_count(format('select count(*) from plan_steps(%L)', :'p1'), 0, 'antes do aceite não dá para agendar pelo plano');
select format($q$insert into appointments (clinic_id,dentist_id,patient_id,created_by,plan_item_id,starts_at,ends_at) values (%L,%L,%%L,auth.uid(),%%L,now() - %%L::interval, now() - %%L::interval + interval '10 minutes') $q$, :'c1', :'d1') as marca \gset
select pg_temp.expect_error(format(:'marca', :'p1', :'i1', '1 day', '1 day'), 'etapa_indisponivel', 'etapa sem aceite não é agendada');

-- Aceite
select pg_temp.expect_error(format('select public.accept_treatment_plan(%L,%L,%L,current_date + 5)', :'plano', :'d1', 'Maria'), 'data_futura', 'aceite no futuro recusado');
select pg_temp.expect_error(format('select public.accept_treatment_plan(%L,%L,%L,current_date - 5)', :'plano', :'d1', ' '), 'campos_obrigatorios', 'aceite exige o nome');
select public.accept_treatment_plan(:'plano', :'d1', 'Maria', current_date - 5);
select pg_temp.expect_count('select total_cents::int from treatment_plan_versions', 120000, 'versão aceita guarda o total com desconto');
select pg_temp.expect_count($q$select count(*) from clinical_entries where kind='plan' and entry_date = current_date - 5 and jsonb_array_length(teeth) = 2 and teeth @> '[{"tooth":36,"treatment":"restoration","points":["O","M"],"status":"todo"},{"tooth":36,"treatment":"root_canal","points":["R"],"status":"todo"}]'$q$, 1, 'aceite entra na ficha e no odontograma');
select pg_temp.expect_count($q$select count(*) from clinical_entries where description ~ '[0-9]{3}|R\$'$q$, 0, 'ficha não mostra valores');
select pg_temp.expect_error(format('select public.accept_treatment_plan(%L,%L,%L,current_date)', :'plano', :'d1', 'Maria'), 'plano_ja_aprovado', 'não aceita duas vezes');
reset role;

-- Recepção agenda pela etapa sem ver o plano
select pg_temp.as_user(:'b', 'recep@x.com');
select pg_temp.expect_count('select (select count(*) from treatment_plans)+(select count(*) from treatment_plan_items)+(select count(*) from treatment_plan_versions)+(select count(*) from treatment_plan_sessions)', 0, 'recepção não lê o plano nem os valores');
select pg_temp.expect_count(format($q$select count(*) from plan_steps(%L) where available and label in ('Canal, dente 36','Restauração, dente 36','Limpeza')$q$, :'p1'), 3, 'recepção vê as etapas para agendar');
select format(:'marca', :'p1', :'i1', '4 days', '4 days') as sql \gset
:sql returning id as a1 \gset
select format(:'marca', :'p1', :'i1', '3 days', '3 days') as sql \gset
:sql returning id as a2 \gset
select pg_temp.expect_error(format(:'marca', :'p1', :'i1', '2 days', '2 days'), 'etapa_indisponivel', 'não marca mais consultas que sessões');
select pg_temp.expect_error(format(:'marca', :'p2', :'i2', '2 days', '2 days'), 'etapa_indisponivel', 'etapa de outro paciente recusada');
update appointments set status = 'cancelled' where id = :'a2';
select format(:'marca', :'p1', :'i1', '2 days', '2 days') as sql \gset
:sql returning id as a3 \gset
select pg_temp.expect_error(format($q$update appointments set status='scheduled' where id=%L$q$, :'a2'), 'etapa_indisponivel', 'não reabre se a sessão já foi remarcada');
select pg_temp.expect_error(format($q$select public.conclude_appointment(%L,'[]','','urgency',null)$q$, :'a1'), 'not_allowed', 'recepção não conclui pelo dentista');
select pg_temp.expect_error(format($q$update appointments set conclusion_entry_id=gen_random_uuid() where id=%L$q$, :'a1'), 'not_allowed', 'recepção não forja a conclusão');
reset role;
select pg_temp.as_user(:'c', 'outro@x.com');
select pg_temp.expect_error(format('select * from plan_steps(%L)', :'p1'), 'not_allowed', 'outro consultório não vê etapas');
select pg_temp.expect_count('select count(*) from treatment_plans', 0, 'outro consultório não vê planos');
reset role;

-- Conclusão
select pg_temp.as_user(:'a', 'dono@x.com');
select pg_temp.expect_error(format($q$select public.conclude_appointment(%L,'[]','',null,null)$q$, :'a1'), 'motivo_obrigatorio', 'sem etapa exige motivo');
select public.conclude_appointment(:'a1', jsonb_build_array(jsonb_build_object('id', :'i1', 'finished', false)), 'Instrumentação', null, null);
select pg_temp.expect_count(format($q$select count(*) from treatment_plan_items where id=%L and sessions_done=1 and completed_at is null$q$, :'i1'), 1, 'primeira sessão conta sem concluir a etapa');
select pg_temp.expect_count(format($q$select count(*) from clinical_entries e join appointments a on a.conclusion_entry_id=e.id where a.id=%L and a.status='done' and e.entry_date = (a.starts_at at time zone 'America/Sao_Paulo')::date and e.teeth='[]' and e.description like '%%Instrumentação'$q$, :'a1'), 1, 'conclusão grava a data e o texto na ficha');
select pg_temp.expect_error(format($q$select public.conclude_appointment(%L,'[]','','urgency',null)$q$, :'a1'), 'atendimento_ja_registrado', 'não conclui duas vezes');
select pg_temp.expect_error(format($q$update appointments set status='scheduled' where id=%L$q$, :'a1'), 'consulta_concluida', 'consulta concluída não é reaberta direto');
-- Na segunda consulta faz duas etapas de uma vez.
select public.conclude_appointment(:'a3', jsonb_build_array(jsonb_build_object('id', :'i1', 'finished', true), jsonb_build_object('id', :'i2', 'finished', true)), '', null, null);
select pg_temp.expect_count($q$select count(*) from treatment_plan_items where completed_at is not null$q$, 2, 'uma consulta conclui duas etapas');
select pg_temp.expect_count($q$select count(*) from clinical_entries where teeth @> '[{"tooth":36,"treatment":"root_canal","status":"done"},{"tooth":36,"treatment":"restoration","points":["O","M"],"status":"done"}]'$q$, 1, 'odontograma recebe os dentes tratados');
-- Desfazer
select pg_temp.expect_error(format($q$select public.undo_conclusion(%L,' ')$q$, :'a3'), 'campos_obrigatorios', 'desfazer exige motivo');
select public.undo_conclusion(:'a3', 'paciente errado');
select pg_temp.expect_count(format($q$select count(*) from treatment_plan_items where (id=%L and sessions_done=1 or id=%L and sessions_done=0) and completed_at is null$q$, :'i1', :'i2'), 2, 'desfazer devolve as etapas');
select pg_temp.expect_count(format($q$select count(*) from clinical_entries c join clinical_entries o on o.id=c.amends_id where c.teeth='[]' and o.appointment_id=%L$q$, :'a3'), 1, 'desfazer vira correção na ficha');
select pg_temp.expect_count(format($q$select count(*) from appointments where id=%L and status='scheduled' and plan_item_id=%L$q$, :'a3', :'i1'), 1, 'consulta volta para agendada');

-- Alteração do plano
select jsonb_agg(jsonb_build_object('id', id, 'tooth', tooth, 'points', points, 'sessions', sessions, 'price_cents', price_cents) order by position) as atuais from treatment_plan_items \gset
select format('select public.save_treatment_plan(%L,%L,%L,%%L,%%L,null)', :'plano', :'p1', :'d1') as altera \gset
select pg_temp.expect_error(format(:'altera', (:'atuais'::jsonb - 0)::text, 5000), 'etapa_em_andamento', 'etapa já começada não sai do plano');
select format(:'altera', jsonb_set(:'atuais', '{2,sessions}', '3')::text, 5000) as sql \gset
:sql;
select pg_temp.expect_count($q$select count(*) from treatment_plans where status='accepted'$q$, 1, 'mudar só as sessões não pede novo aceite');
select format(:'altera', (:'atuais'::jsonb - 1)::text, 5000) as sql \gset
:sql;
select pg_temp.expect_count($q$select count(*) from treatment_plans where status='draft'$q$, 1, 'tirar etapa pede novo aceite');
select pg_temp.expect_error(format(:'marca', :'p1', :'i2', '1 day', '1 day'), 'etapa_indisponivel', 'etapa retirada não é agendada');
select public.accept_treatment_plan(:'plano', :'d1', 'Maria', current_date - 1);
select pg_temp.expect_count($q$select count(*) from treatment_plan_versions$q$, 2, 'versão anterior continua guardada');
select pg_temp.expect_count($q$select count(*) from clinical_entries where kind='plan' and teeth = '[{"tooth":36,"points":["O","M"],"status":"cleared","treatment":"restoration"},{"tooth":36,"points":["R"],"status":"todo","treatment":"root_canal"}]'$q$, 1, 'etapa retirada sai do odontograma');
select pg_temp.expect_error(format('select public.cancel_treatment_plan(%L,%L,%L)', :'plano', :'d1', 'x'), 'etapa_com_consulta', 'não encerra com consulta marcada');
-- Termina tudo: a consulta agendada para o canal e outra para a limpeza.
select public.conclude_appointment(:'a3', jsonb_build_array(jsonb_build_object('id', :'i1', 'finished', true), jsonb_build_object('id', :'i3', 'finished', true)), null, null, null);
select pg_temp.expect_count($q$select count(*) from treatment_plans where status='finished'$q$, 1, 'plano termina quando não falta etapa');
select public.undo_conclusion(:'a3', 'teste');
select pg_temp.expect_count($q$select count(*) from treatment_plans where status='accepted'$q$, 1, 'desfazer reabre o plano');
update appointments set status = 'cancelled' where id = :'a3';
select public.cancel_treatment_plan(:'plano', :'d1', 'mudou de cidade');
select pg_temp.expect_error(format(:'altera', :'atuais', 0), 'plano_encerrado', 'plano encerrado não é alterado');
select pg_temp.expect_count(format('select count(*) from plan_steps(%L)', :'p1'), 0, 'plano encerrado não oferece etapas');

-- Sem plano: motivo fica na consulta e na ficha
select format(:'marca', :'p2', null, '1 day', '1 day') as sql \gset
:sql returning id as a4 \gset
select pg_temp.expect_error(format($q$select public.conclude_appointment(%L,'[]','','other',' ')$q$, :'a4'), 'motivo_obrigatorio', 'outro motivo exige descrição');
select public.conclude_appointment(:'a4', '[]', null, 'urgency', null);
select pg_temp.expect_count($q$select count(*) from appointments a join clinical_entries e on e.id=a.conclusion_entry_id where a.no_plan_reason='urgency' and e.description like '%urgência%'$q$, 1, 'urgência sem plano com motivo registrado');
select pg_temp.expect_count($q$select count(*) from audit_log where entity='treatment_plans' and details::text like '%secreta%'$q$, 0, 'log não guarda conteúdo');
select pg_temp.expect_error(format('delete from patients where id=%L', :'p1'), 'prontuario_guarda_legal', 'paciente com plano aceito não é excluído');
insert into patients (clinic_id, full_name) values (:'c1', 'Rascunho') returning id as p3 \gset
select public.save_treatment_plan(null, :'p3', :'d1', :'itens', 0, null);
delete from patients where id = :'p3';
delete from clinic_procedures where name = 'Limpeza';
select pg_temp.expect_count($q$select count(*) from treatment_plan_items where name='Limpeza' and procedure_id is null$q$, 1, 'excluir da tabela não apaga do plano');
reset role;
begin;
update clinical_entries set created_at = now() - interval '21 years';
update treatment_plan_versions set created_at = now() - interval '21 years';
select pg_temp.as_user(:'a', 'dono@x.com');
delete from dentists where id = :'d2';
delete from patients where id = :'p1';
select pg_temp.expect_count(format('select count(*) from treatment_plans where patient_id=%L', :'p1'), 0, 'após 20 anos o plano sai com o paciente');
rollback;
reset role;
select pg_temp.as_user(:'a', 'dono@x.com');
select public.delete_clinic(:'c1', 'Plano 1');
reset role;
select pg_temp.expect_count(format('select ((select count(*) from treatment_plans where clinic_id=%1$L)+(select count(*) from appointments where clinic_id=%1$L))::int', :'c1'), 0, 'encerrar a conta apaga os planos');
select set_config('request.jwt.claims', '', false);
set role anon;
select pg_temp.expect_error('select count(*) from treatment_plans', 'permission denied', 'anônimo não lê planos');
select pg_temp.expect_error('select count(*) from clinic_procedures', 'permission denied', 'anônimo não lê valores');
reset role;
select 'TODOS OS TESTES DO PLANO PASSARAM' as resultado;
