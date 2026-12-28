-- Teste do horário próprio (rodar num banco de teste novo, depois das migrações).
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

select pg_temp.as_user(:'a', 'dono@x.com');
select public.create_clinic('Horarios 1', 'Dra. Ana') as c1 \gset
insert into dentists (clinic_id, full_name) values (:'c1', 'Dra. Ana') returning id as d1 \gset
insert into dentists (clinic_id, full_name, user_id) values (:'c1', 'Dr. Davi', :'d') returning id as d2 \gset
insert into working_hours (clinic_id, dentist_id, weekday, start_time, end_time) values
  (:'c1', :'d1', 1, '08:00', '12:00'), (:'c1', :'d2', 1, '08:00', '12:00');
select pg_temp.expect_count('select count(*) from working_hours', 2, 'dona define o horário de todos');
reset role;
insert into clinic_members (clinic_id, user_id, role, full_name, email) values
  (:'c1', :'b', 'reception', 'Bia', 'recep@x.com'), (:'c1', :'d', 'dentist', 'Davi', 'admin@x.com');
select pg_temp.as_user(:'c', 'outro@x.com');
select public.create_clinic('Horarios 2', 'Dr. Carlos') as c2 \gset
insert into dentists (clinic_id, full_name, user_id) values (:'c2', 'Dr. Carlos', :'c') returning id as d3 \gset
reset role;

select format($q$insert into working_hours (clinic_id,dentist_id,weekday,start_time,end_time) values (%L,%L,2,'13:00','18:00')$q$, :'c1', :'d1') as ins_ana \gset
select format($q$insert into working_hours (clinic_id,dentist_id,weekday,start_time,end_time) values (%L,%L,2,'13:00','18:00')$q$, :'c1', :'d2') as ins_davi \gset

-- Dentista
select pg_temp.as_user(:'d', 'admin@x.com');
:ins_davi;
select pg_temp.expect_count(format($q$with u as (update working_hours set end_time='11:00' where dentist_id=%L and weekday=1 returning 1) select count(*) from u$q$, :'d2'), 1, 'dentista altera o próprio horário');
select pg_temp.expect_error(:'ins_ana', 'row-level security', 'dentista não cria horário de outro dentista');
select pg_temp.expect_error(format($q$update working_hours set dentist_id=%L where dentist_id=%L$q$, :'d1', :'d2'), 'row-level security', 'dentista não passa horário para outro dentista');
select pg_temp.expect_count($q$with x as (delete from working_hours returning 1) select count(*) from x$q$, 2, 'dentista só apaga os próprios horários');
select pg_temp.expect_count('select count(*) from working_hours', 1, 'horário da colega continua');
select pg_temp.expect_count($q$with u as (update dentists set slot_minutes=60 returning 1) select count(*) from u$q$, 0, 'dentista não altera o cadastro');
:ins_davi;
reset role;

-- Recepção e outro consultório
select pg_temp.as_user(:'b', 'recep@x.com');
select pg_temp.expect_error(:'ins_davi', 'row-level security', 'recepção não cria horário');
select pg_temp.expect_count($q$with x as (delete from working_hours returning 1) select count(*) from x$q$, 0, 'recepção não apaga horário');
reset role;
select pg_temp.as_user(:'c', 'outro@x.com');
select pg_temp.expect_error(:'ins_davi', 'row-level security', 'outro consultório não cria horário');
select pg_temp.expect_count('select count(*) from working_hours', 0, 'outro consultório não vê horários');
reset role;

-- Quem saiu da equipe perde o acesso, mesmo com o login ainda ligado ao cadastro
delete from clinic_members where clinic_id = :'c1' and user_id = :'d';
select pg_temp.as_user(:'d', 'admin@x.com');
select pg_temp.expect_error(:'ins_davi', 'row-level security', 'ex-membro não cria horário');
select pg_temp.expect_count($q$with x as (delete from working_hours returning 1) select count(*) from x$q$, 0, 'ex-membro não apaga horário');
reset role;
select 'TODOS OS TESTES DE HORÁRIOS PASSARAM' as resultado;
