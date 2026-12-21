-- Teste LGPD (rodar depois dos outros testes).
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(p uuid, e text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'email', e)::text, false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.expect_error(p_sql text, p_label text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then raise notice 'OK % (erro: %)', p_label, sqlerrm; return; end;
  raise exception 'FALHOU: % deveria dar erro', p_label;
end $$;
select id as c1 from public.clinics where name = 'Agenda 1' \gset
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'dono@x.com');
insert into patients (clinic_id, full_name, phone) values (:'c1', 'Paciente LGPD', '11900000000') returning id as p \gset
update patients set phone = '11911111111', notes = 'alergia' where id = :'p';
select public.log_event(:'c1', 'export', 'patients', :'p');
select string_agg(action || ':' || coalesce(details->>'campos',''), ' ' order by id) as "OK registro do paciente" from audit_log where entity_id = :'p';
select count(*) = 0 as "OK registro não guarda valores" from audit_log where details::text like '%alergia%' or details::text like '%1191111%';
delete from patients where id = :'p';
select count(*) as "OK exclusão registrada" from audit_log where entity_id = :'p' and action = 'delete';
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c', 'outro@x.com');
select count(*) = 0 as "OK outro consultório não vê o registro" from audit_log where clinic_id = :'c1';
select pg_temp.expect_error(format('select public.delete_clinic(%L, %L)', :'c1', 'Agenda 1'), 'outro não apaga consultório alheio');
select pg_temp.expect_error(format($q$select public.log_event(%L, 'export', 'patients', null)$q$, :'c1'), 'outro não grava registro em consultório alheio');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'dono@x.com');
select pg_temp.expect_error(format('select public.delete_clinic(%L, %L)', :'c1', 'nome errado'), 'confirmação errada não apaga');
select public.delete_clinic(:'c1', 'agenda 1');
reset role;
select count(*) = 0 as "OK consultório e dados apagados" from (select id from clinics where id = :'c1' union all select id from patients where clinic_id = :'c1' union all select id from appointments where clinic_id = :'c1') x;
