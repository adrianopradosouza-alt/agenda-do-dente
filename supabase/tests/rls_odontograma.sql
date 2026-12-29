-- Teste do odontograma (rodar num banco de teste novo, depois das migrações).
-- A = dona e dentista, B = recepção.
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
    raise notice 'OK % (erro: %)', p_label, sqlerrm; return;
  end;
  raise exception 'FALHOU: % deveria dar erro', p_label;
end $$;
create or replace function pg_temp.expect_count(p_sql text, p_n int, p_label text) returns void language plpgsql as $$
declare n int; begin execute p_sql into n;
  if n <> p_n then raise exception 'FALHOU: % (esperado %, veio %)', p_label, p_n, n; end if;
  raise notice 'OK %', p_label; end $$;


\set a '00000000-0000-0000-0000-00000000000a'
\set b '00000000-0000-0000-0000-00000000000b'

select pg_temp.as_user(:'a', 'dono@x.com');
select public.create_clinic('Odontograma 1', 'Dra. Ana') as c1 \gset
insert into dentists (clinic_id, full_name, user_id, cro, cro_uf) values (:'c1', 'Dra. Ana', :'a', '12345', 'SP') returning id as d1 \gset
insert into patients (clinic_id, full_name) values (:'c1', 'João') returning id as p1 \gset
reset role;
insert into clinic_members (clinic_id, user_id, role, full_name, email) values (:'c1', :'b', 'reception', 'Bia', 'recep@x.com');

create or replace function pg_temp.ins(p_c uuid, p_p uuid, p_d uuid, p_teeth text) returns text language sql as $$
  select format('insert into clinical_entries (clinic_id,patient_id,dentist_id,kind,entry_date,description,teeth) values (%L,%L,%L,''evolution'',current_date - 1,''x'',%L)', p_c, p_p, p_d, p_teeth)
$$;

select pg_temp.as_user(:'a', 'dono@x.com');
insert into clinical_entries (clinic_id,patient_id,dentist_id,kind,entry_date,description) values (:'c1', :'p1', :'d1', 'evolution', current_date - 1, 'sem dentes');
select pg_temp.expect_count($q$select count(*) from clinical_entries where teeth = '[]'$q$, 1, 'registro sem marcação continua aceito');
select pg_temp.ins(:'c1', :'p1', :'d1', '[{"tooth":36,"points":["O","M"],"treatment":"restoration","status":"done"},{"tooth":75,"points":[],"treatment":"extraction","status":"todo"}]') as ok \gset
:ok;
select pg_temp.expect_count($q$select count(*) from clinical_entries where teeth->0->>'tooth' = '36'$q$, 1, 'marcação válida gravada');
select pg_temp.expect_error(pg_temp.ins(:'c1', :'p1', :'d1', '[{"tooth":19,"points":["O"],"treatment":"restoration","status":"done"}]'), 'teeth_check', 'dente inexistente recusado');
select pg_temp.expect_error(pg_temp.ins(:'c1', :'p1', :'d1', '[{"tooth":56,"points":["O"],"treatment":"restoration","status":"done"}]'), 'teeth_check', 'decíduo inexistente recusado');
select pg_temp.expect_error(pg_temp.ins(:'c1', :'p1', :'d1', '[{"tooth":36,"points":["X"],"treatment":"restoration","status":"done"}]'), 'teeth_check', 'ponto inexistente recusado');
select pg_temp.expect_error(pg_temp.ins(:'c1', :'p1', :'d1', '[{"tooth":36,"points":["O"],"treatment":"abc","status":"done"}]'), 'teeth_check', 'tratamento inexistente recusado');
select pg_temp.expect_error(pg_temp.ins(:'c1', :'p1', :'d1', '[{"tooth":36,"points":["O"],"treatment":"restoration"}]'), 'teeth_check', 'situação obrigatória');
select pg_temp.expect_error(pg_temp.ins(:'c1', :'p1', :'d1', '{"tooth":36}'), 'teeth_check', 'formato errado recusado');
select pg_temp.expect_error($q$update clinical_entries set teeth = '[]'$q$, 'permission denied', 'marcação não pode ser editada');
select pg_temp.expect_count($q$select count(*) from audit_log where details::text like '%restoration%'$q$, 0, 'log não guarda as marcações');
reset role;

select pg_temp.as_user(:'b', 'recep@x.com');
select pg_temp.expect_count('select count(teeth) from clinical_entries', 0, 'recepção não vê o odontograma');
select pg_temp.expect_error(pg_temp.ins(:'c1', :'p1', :'d1', '[]'), 'not_allowed', 'recepção não marca dentes');
reset role;
select 'TODOS OS TESTES PASSARAM' as resultado;
