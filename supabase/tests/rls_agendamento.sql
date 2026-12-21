-- Teste do agendamento online (rodar num banco de teste novo, depois das migrações).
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

select (current_date + 5) as dia, extract(dow from current_date + 5)::int as dow \gset

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'dono@x.com');
select public.create_clinic('Sorriso', 'Dra. Ana') as c1 \gset
insert into dentists (clinic_id, full_name, slot_minutes) values (:'c1', 'Dra. Ana', 30) returning id as d1 \gset
insert into working_hours (clinic_id, dentist_id, weekday, start_time, end_time) values (:'c1', :'d1', :dow, '09:00', '10:00');
insert into dentists (clinic_id, full_name, online_booking) values (:'c1', 'Dr. Fora', false) returning id as d2 \gset
insert into working_hours (clinic_id, dentist_id, weekday, start_time, end_time) values (:'c1', :'d2', :dow, '09:00', '10:00');
reset role;

-- Desligado: página não existe.
select set_config('request.jwt.claims', '', false);
set role anon;
select pg_temp.expect_count($q$select count(*) from (select public.booking_page('sorriso') p) x where p is not null$q$, 0, 'link desligado não abre');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'dono@x.com');
update clinics set booking_enabled = true, booking_slug = 'sorriso' where id = :'c1';
reset role;

select set_config('request.jwt.claims', '', false);
set role anon;
select pg_temp.expect_count($q$select jsonb_array_length(public.booking_page('SORRISO')->'dentists')$q$, 1, 'página mostra só dentista que aceita online');
select pg_temp.expect_count(format($q$select count(*) from public.booking_slots('sorriso', %L, %L)$q$, :'d1', :'dia'), 2, 'dois horários livres');
select pg_temp.expect_count(format($q$select count(*) from public.booking_slots('sorriso', %L, %L)$q$, :'d2', :'dia'), 0, 'dentista fora do online sem horários');
select pg_temp.expect_count(format($q$select count(*) from public.booking_slots('sorriso', %L, %L)$q$, :'d1', current_date + 60), 0, 'além do limite de dias, sem horários');
select pg_temp.expect_error('select count(*) from booking_requests', 'anônimo não lê pedidos');
select pg_temp.expect_error('select count(*) from patients', 'anônimo não lê pacientes');
select public.booking_slots('sorriso', :'d1', :'dia') as slot1 limit 1 \gset
select public.booking_request('sorriso', :'d1', :'slot1', 'Maria Souza', '(11) 98888-7777', null, 'dor no dente') as r1 \gset
select pg_temp.expect_count(format($q$select count(*) from public.booking_slots('sorriso', %L, %L)$q$, :'d1', :'dia'), 1, 'horário pedido fica reservado');
select pg_temp.expect_error(format($q$select public.booking_request('sorriso', %L, %L, 'Outro', '11977776666', null, null)$q$, :'d1', :'slot1'), 'mesmo horário não pode ser pedido duas vezes');
select pg_temp.expect_error(format($q$select public.booking_request('sorriso', %L, %L::timestamptz + interval '7 minutes', 'Outro', '11977776666', null, null)$q$, :'d1', :'slot1'), 'horário fora da grade recusado');
select pg_temp.expect_error(format($q$select public.booking_request('sorriso', %L, %L::timestamptz + interval '30 minutes', 'Fulano', '123', null, null)$q$, :'d1', :'slot1'), 'telefone inválido recusado');
select pg_temp.expect_error(format($q$select public.booking_approve(%L)$q$, :'r1'), 'anônimo não aprova');
reset role;

-- Outro consultório não vê nem aprova.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c', 'outro@x.com');
select pg_temp.expect_count('select count(*) from booking_requests', 0, 'outro consultório não vê pedidos');
select pg_temp.expect_error(format($q$select public.booking_approve(%L)$q$, :'r1'), 'outro consultório não aprova');
select pg_temp.expect_count(format($q$with u as (update clinics set booking_note = 'x' where id = %L returning 1) select count(*) from u$q$, :'c1'), 0, 'outro consultório não muda configuração');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'dono@x.com');
select pg_temp.expect_count(format('select count(*) from booking_requests where clinic_id = %L and status = ''pending''', :'c1'), 1, 'equipe vê o pedido');
select pg_temp.expect_count(format('select count(*) from patients where clinic_id = %L', :'c1'), 0, 'paciente não é cadastrado antes da aprovação');
select public.booking_approve(:'r1') as a1 \gset
select pg_temp.expect_count(format('select count(*) from patients where clinic_id = %L and phone = ''11988887777''', :'c1'), 1, 'aprovação cadastra o paciente');
select pg_temp.expect_count(format($q$select count(*) from appointments where id = %L and status = 'scheduled'$q$, :'a1'), 1, 'aprovação cria a consulta');
select pg_temp.expect_error(format($q$select public.booking_approve(%L)$q$, :'r1'), 'não aprova duas vezes');
reset role;

select set_config('request.jwt.claims', '', false);
set role anon;
select pg_temp.expect_count(format($q$select count(*) from public.booking_slots('sorriso', %L, %L)$q$, :'d1', :'dia'), 1, 'consulta aprovada continua ocupando o horário');
select public.booking_slots('sorriso', :'d1', :'dia') as slot2 limit 1 \gset
select public.booking_request('sorriso', :'d1', :'slot2', 'Maria Souza', '11988887777', null, null) as r2 \gset
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'dono@x.com');
select public.booking_reject(:'r2');
select pg_temp.expect_count(format('select count(*) from patients where clinic_id = %L', :'c1'), 1, 'recusa não cadastra paciente');
reset role;
select set_config('request.jwt.claims', '', false);
set role anon;
select pg_temp.expect_count(format($q$select count(*) from public.booking_slots('sorriso', %L, %L)$q$, :'d1', :'dia'), 1, 'horário recusado volta a ficar livre');
select public.booking_request('sorriso', :'d1', :'slot2', 'Maria Souza', '11988887777', null, null) as r3 \gset
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'dono@x.com');
select public.booking_approve(:'r3');
select pg_temp.expect_count(format('select count(*) from patients where clinic_id = %L', :'c1'), 1, 'mesmo telefone reaproveita o cadastro');
reset role;
update clinics set plan_status = 'blocked' where id = :'c1';
select pg_temp.expect_count($q$select count(*) from (select public.booking_page('sorriso') p) x where p is not null$q$, 0, 'consultório bloqueado não recebe pedidos');
select 'TODOS OS TESTES DO AGENDAMENTO PASSARAM' as resultado;
