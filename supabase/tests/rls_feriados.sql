-- Teste dos feriados (rodar num banco de teste novo, depois das migrações).
-- A = dona, B = recepção, D = dentista com login ligado, C = outro consultório.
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
select (current_date + 5) as dia, (current_date + 6) as dia2 \gset

-- Páscoa em datas conhecidas
select pg_temp.expect_count($q$select count(*) from (values (2024, date '2024-03-31'), (2025, '2025-04-20'), (2026, '2026-04-05'),
  (2027, '2027-03-28'), (2038, '2038-04-25'), (2049, '2049-04-18')) v(y, e) where public.easter_sunday(y) = e$q$, 6, 'cálculo da Páscoa');

select pg_temp.as_user(:'a', 'dono@x.com');
select public.create_clinic('Feriados 1', 'Dra. Ana') as c1 \gset
select pg_temp.expect_count('select count(*) from holidays where yearly and scope = ''national''', 9, 'nacionais fixos já vêm prontos');
select pg_temp.expect_count('select count(*) from holidays where name = ''Sexta-feira Santa'' and not yearly', 26, 'Sexta-feira Santa de cada ano');
select pg_temp.expect_count('select count(*) from audit_log where entity = ''holidays''', 0, 'carga automática não polui o registro de atividades');
-- Sem os nacionais, para o teste não depender do dia em que roda.
delete from holidays;
insert into dentists (clinic_id, full_name) values (:'c1', 'Dra. Ana') returning id as d1 \gset
insert into dentists (clinic_id, full_name, user_id) values (:'c1', 'Dr. Davi', :'d') returning id as d2 \gset
insert into working_hours (clinic_id, dentist_id, weekday, start_time, end_time)
  select :'c1', x::uuid, w, '09:00', '10:00' from unnest(array[:'d1', :'d2']) x, generate_series(0, 6) w;
insert into patients (clinic_id, full_name) values (:'c1', 'Maria') returning id as p1 \gset
update clinics set booking_enabled = true, booking_slug = 'feriados1' where id = :'c1';
-- Consulta marcada antes de a data virar feriado
insert into appointments (clinic_id, dentist_id, patient_id, starts_at, ends_at, created_by)
  values (:'c1', :'d1', :'p1', (:'dia'::date + time '15:00') at time zone 'America/Sao_Paulo', (:'dia'::date + time '15:30') at time zone 'America/Sao_Paulo', :'a') returning id as ap1 \gset
-- Feriado anual cadastrado com o ano anterior; e um que vale só na data
insert into holidays (clinic_id, name, day, yearly) values (:'c1', 'Aniversário da cidade', (:'dia'::date - interval '1 year')::date, true);
insert into holidays (clinic_id, name, day) values (:'c1', 'Dia único', :'dia2'::date - 365);
select pg_temp.expect_error(format($q$insert into holidays (clinic_id,name,day,yearly) values (%L,'Repetido',%L,true)$q$, :'c1', :'dia'), 'holidays_yearly_key', 'não repete a mesma data');
reset role;
insert into clinic_members (clinic_id, user_id, role, full_name, email) values
  (:'c1', :'b', 'reception', 'Bia', 'recep@x.com'), (:'c1', :'d', 'dentist', 'Davi', 'admin@x.com');

select format($q$insert into appointments (clinic_id,dentist_id,patient_id,starts_at,ends_at,created_by) values (%L,%L,%L,(%L::date + time '09:00') at time zone 'America/Sao_Paulo',(%L::date + time '09:30') at time zone 'America/Sao_Paulo',auth.uid())$q$, :'c1', :'d1', :'p1', :'dia', :'dia') as marca_ana \gset
select format($q$insert into appointments (clinic_id,dentist_id,patient_id,starts_at,ends_at,created_by) values (%L,%L,%L,(%L::date + time '09:00') at time zone 'America/Sao_Paulo',(%L::date + time '09:30') at time zone 'America/Sao_Paulo',auth.uid())$q$, :'c1', :'d2', :'p1', :'dia', :'dia') as marca_davi \gset
select format($q$insert into holiday_unlocks (clinic_id,dentist_id,day) values (%L,%L,%L)$q$, :'c1', :'d1', :'dia') as abre_ana \gset
select format($q$insert into holiday_unlocks (clinic_id,dentist_id,day) values (%L,%L,%L)$q$, :'c1', :'d2', :'dia') as abre_davi \gset

-- Bloqueio
select pg_temp.as_user(:'b', 'recep@x.com');
select pg_temp.expect_error(:'marca_ana', 'feriado_bloqueado', 'feriado bloqueia a primeira dentista');
select pg_temp.expect_error(:'marca_davi', 'feriado_bloqueado', 'feriado bloqueia o segundo dentista');
select pg_temp.expect_count(format($q$with u as (update appointments set notes='x', status='confirmed' where id=%L returning 1) select count(*) from u$q$, :'ap1'), 1, 'consulta já marcada continua editável');
select pg_temp.expect_error(format($q$update appointments set starts_at=starts_at + interval '1 hour', ends_at=ends_at + interval '1 hour' where id=%L$q$, :'ap1'), 'feriado_bloqueado', 'não remarca dentro do feriado');
update appointments set status = 'cancelled' where id = :'ap1';
select pg_temp.expect_error(format($q$update appointments set status='scheduled' where id=%L$q$, :'ap1'), 'feriado_bloqueado', 'não reabre consulta cancelada no feriado');
insert into appointments (clinic_id, dentist_id, patient_id, starts_at, ends_at, created_by)
  values (:'c1', :'d1', :'p1', (:'dia2'::date + time '09:00') at time zone 'America/Sao_Paulo', (:'dia2'::date + time '09:30') at time zone 'America/Sao_Paulo', :'b');
insert into appointments (clinic_id, dentist_id, patient_id, starts_at, ends_at, created_by)
  values (:'c1', :'d1', :'p1', (:'dia2'::date - 365 + time '09:00') at time zone 'America/Sao_Paulo', (:'dia2'::date - 365 + time '09:30') at time zone 'America/Sao_Paulo', :'b');
select pg_temp.expect_count('select count(*) from holidays', 2, 'recepção vê os feriados');
select pg_temp.expect_error(format($q$insert into holidays (clinic_id,name,day) values (%L,'X',%L)$q$, :'c1', :'dia2'), 'row-level security', 'recepção não cria feriado');
select pg_temp.expect_count($q$with x as (delete from holidays returning 1) select count(*) from x$q$, 0, 'recepção não apaga feriado');
select pg_temp.expect_error(:'abre_ana', 'row-level security', 'recepção não desbloqueia');
reset role;

-- Página pública
select set_config('request.jwt.claims', '', false);
set role anon;
select pg_temp.expect_count(format($q$select count(*) from public.booking_slots('feriados1', %L, %L)$q$, :'d2', :'dia'), 0, 'agendamento online sem horários no feriado');
select pg_temp.expect_count(format($q$select count(*) from jsonb_array_elements(public.booking_page('feriados1')->'dentists') d where d->'blocked_days' ? %L$q$, :'dia'), 2, 'página informa o dia bloqueado dos dois');
select pg_temp.expect_error('select count(*) from holidays', 'permission denied', 'anônimo não lê a tabela');
reset role;

-- Dentista
select pg_temp.as_user(:'d', 'admin@x.com');
select pg_temp.expect_error(:'abre_ana', 'row-level security', 'dentista não desbloqueia a colega');
select pg_temp.expect_error(format($q$insert into holidays (clinic_id,name,day) values (%L,'X',%L)$q$, :'c1', :'dia2'), 'row-level security', 'dentista não cria feriado');
:abre_davi;
:marca_davi;
select pg_temp.expect_error(:'marca_ana', 'feriado_bloqueado', 'desbloqueio vale só para quem desbloqueou');
reset role;
select set_config('request.jwt.claims', '', false);
set role anon;
select pg_temp.expect_count(format($q$select count(*) from public.booking_slots('feriados1', %L, %L)$q$, :'d2', :'dia'), 1, 'horário desbloqueado aparece online');
select pg_temp.expect_count(format($q$select count(*) from public.booking_slots('feriados1', %L, %L)$q$, :'d1', :'dia'), 0, 'colega segue bloqueada online');
select public.booking_slots('feriados1', :'d2', :'dia') as slot \gset
select public.booking_request('feriados1', :'d2', :'slot', 'Joao Silva', '11988887777', null, null) as r1 \gset
reset role;

-- Bloquear de novo e aprovar pedido que ficou no feriado
select pg_temp.as_user(:'d', 'admin@x.com');
select pg_temp.expect_count($q$with x as (delete from holiday_unlocks returning 1) select count(*) from x$q$, 1, 'dentista bloqueia de novo');
select pg_temp.expect_error(format('select public.booking_approve(%L)', :'r1'), 'feriado_bloqueado', 'pedido em feriado bloqueado não é aprovado');
reset role;
select pg_temp.as_user(:'a', 'dono@x.com');
:abre_ana;
:marca_ana;
select pg_temp.expect_count('select count(*) from audit_log where entity in (''holidays'', ''holiday_unlocks'') and action = ''insert''', 4, 'feriados e desbloqueios ficam no registro de atividades');
reset role;

-- Outro consultório
select pg_temp.as_user(:'c', 'outro@x.com');
select pg_temp.expect_count('select count(*) from holidays', 0, 'outro consultório não vê feriados');
select pg_temp.expect_count('select count(*) from holiday_unlocks', 0, 'outro consultório não vê desbloqueios');
select pg_temp.expect_error(:'abre_davi', 'row-level security', 'outro consultório não desbloqueia');
reset role;
-- Encerrar a conta apaga tudo
select pg_temp.as_user(:'a', 'dono@x.com');
select public.delete_clinic(:'c1', 'Feriados 1');
reset role;
select pg_temp.expect_count('select (select count(*) from holidays) + (select count(*) from holiday_unlocks)', 0, 'encerrar a conta apaga os feriados');
select 'TODOS OS TESTES DE FERIADOS PASSARAM' as resultado;
