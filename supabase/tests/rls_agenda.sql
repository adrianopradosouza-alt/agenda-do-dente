-- Teste da agenda (rodar depois de rls_base.sql, num banco de teste).
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(p uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'email', p_email)::text, false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.expect_error(p_sql text, p_label text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then raise notice 'OK % (erro: %)', p_label, sqlerrm; return; end;
  raise exception 'FALHOU: % deveria dar erro', p_label;
end $$;
create or replace function pg_temp.expect_count(p_sql text, p_n int, p_label text) returns void language plpgsql as $$
declare n int; begin execute p_sql into n;
  if n <> p_n then raise exception 'FALHOU: % (esperado %, veio %)', p_label, p_n, n; end if;
  raise notice 'OK %', p_label; end $$;

-- Dono A cria consultório 1; C cria consultório 2.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'dono@x.com');
select public.create_clinic('Agenda 1', 'Dra. Ana') as c1 \gset
insert into dentists (clinic_id, full_name) values (:'c1', 'Dra. Ana') returning id as d1 \gset
insert into patients (clinic_id, full_name, phone) values (:'c1', 'João', '11999990000') returning id as p1 \gset
insert into appointments (clinic_id, dentist_id, patient_id, starts_at, ends_at, created_by)
  values (:'c1', :'d1', :'p1', '2027-01-04 13:00Z', '2027-01-04 13:30Z', '00000000-0000-0000-0000-00000000000a');
select pg_temp.expect_error(format($q$insert into appointments (clinic_id,dentist_id,patient_id,starts_at,ends_at,created_by) values (%L,%L,%L,'2027-01-04 13:15Z','2027-01-04 13:45Z',%L)$q$, :'c1', :'d1', :'p1', '00000000-0000-0000-0000-00000000000a'), 'conflito de horário bloqueado');
insert into appointments (clinic_id, dentist_id, patient_id, starts_at, ends_at, created_by)
  values (:'c1', :'d1', :'p1', '2027-01-04 13:30Z', '2027-01-04 14:00Z', '00000000-0000-0000-0000-00000000000a');
select pg_temp.expect_count('select count(*) from appointments', 2, 'consulta encostada na anterior é permitida');
update appointments set status = 'cancelled' where starts_at = '2027-01-04 13:00Z';
insert into appointments (clinic_id, dentist_id, patient_id, starts_at, ends_at, created_by)
  values (:'c1', :'d1', :'p1', '2027-01-04 13:00Z', '2027-01-04 13:30Z', '00000000-0000-0000-0000-00000000000a');
select pg_temp.expect_count('select count(*) from appointments', 3, 'horário cancelado pode ser reutilizado');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c', 'outro@x.com');
select public.create_clinic('Agenda 2', 'Dr. Carlos') as c2 \gset
select pg_temp.expect_count('select count(*) from patients', 0, 'outro consultório não vê pacientes');
select pg_temp.expect_count('select count(*) from appointments', 0, 'outro consultório não vê consultas');
select pg_temp.expect_count('select count(*) from dentists', 0, 'outro consultório não vê dentistas');
insert into dentists (clinic_id, full_name) values (:'c2', 'Dr. Carlos') returning id as d2 \gset
select pg_temp.expect_error(format($q$insert into appointments (clinic_id,dentist_id,patient_id,starts_at,ends_at,created_by) values (%L,%L,%L,'2027-01-05 13:00Z','2027-01-05 13:30Z',%L)$q$, :'c2', :'d2', :'p1', '00000000-0000-0000-0000-00000000000c'), 'não usa paciente de outro consultório');
select pg_temp.expect_error(format($q$insert into patients (clinic_id, full_name) values (%L, 'Invasor')$q$, :'c1'), 'não cria paciente em outro consultório');
select pg_temp.expect_count(format($q$with u as (update appointments set status='cancelled' where clinic_id=%L returning 1) select count(*) from u$q$, :'c1'), 0, 'não altera consulta de outro consultório');
reset role;

-- Recepção (B) do consultório 1, se existir do teste anterior, não configura dentistas.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'recep@x.com');
select pg_temp.expect_error(format($q$insert into dentists (clinic_id, full_name) values (%L, 'X')$q$, :'c1'), 'recepção não cadastra dentista');
reset role;
select 'TODOS OS TESTES DA AGENDA PASSARAM' as resultado;
