-- Teste das salas (rodar num banco de teste novo, depois das migrações).
-- A = dona, B = recepção, C = outro consultório.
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

select pg_temp.as_user(:'c', 'outro@x.com');
select public.create_clinic('Salas 2', 'Dr. Carlos') as c2 \gset
insert into rooms (clinic_id, name) values (:'c2', 'Sala 1') returning id as rx \gset
reset role;

select pg_temp.as_user(:'a', 'dono@x.com');
select public.create_clinic('Salas 1', 'Dra. Ana') as c1 \gset
-- Sem os nacionais, para o teste não depender do dia em que roda.
delete from holidays;
insert into dentists (clinic_id, full_name) values (:'c1', 'Dra. Ana') returning id as d1 \gset
insert into dentists (clinic_id, full_name) values (:'c1', 'Dr. Davi') returning id as d2 \gset
insert into patients (clinic_id, full_name) values (:'c1', 'Maria') returning id as p1 \gset
insert into rooms (clinic_id, name) values (:'c1', 'Sala 1') returning id as r1 \gset
insert into rooms (clinic_id, name) values (:'c1', 'Sala 2') returning id as r2 \gset
select pg_temp.expect_error(format($q$insert into rooms (clinic_id,name) values (%L,' sala 1 ')$q$, :'c1'), 'rooms_name_key', 'não repete o nome da sala');
select pg_temp.expect_count('select count(*) from rooms', 2, 'dona vê só as salas dela');
reset role;
insert into clinic_members (clinic_id, user_id, role, full_name, email) values (:'c1', :'b', 'reception', 'Bia', 'recep@x.com');

-- %1 dentista, %2 sala, %3 início, %4 fim
select format($q$insert into appointments (clinic_id,dentist_id,patient_id,created_by,room_id,starts_at,ends_at) values (%L,%%L,%L,auth.uid(),%%L,%%L,%%L)$q$, :'c1', :'p1') as marca \gset

select pg_temp.as_user(:'b', 'recep@x.com');
select pg_temp.expect_count('select count(*) from rooms', 2, 'recepção vê as salas');
select pg_temp.expect_error(format($q$insert into rooms (clinic_id,name) values (%L,'X')$q$, :'c1'), 'row-level security', 'recepção não cria sala');
select pg_temp.expect_count($q$with x as (update rooms set name = 'X' || name returning 1) select count(*) from x$q$, 0, 'recepção não altera sala');
select format(:'marca', :'d1', :'r1', '2027-01-04 13:00Z', '2027-01-04 13:30Z') as sql \gset
:sql;
select pg_temp.expect_error(format(:'marca', :'d2', :'r1', '2027-01-04 13:15Z', '2027-01-04 13:45Z'), 'appointments_room_no_overlap', 'outro dentista não usa a sala ocupada');
select format(:'marca', :'d2', :'r2', '2027-01-04 13:15Z', '2027-01-04 13:45Z') as sql \gset
:sql;
select pg_temp.expect_count('select count(*) from appointments', 2, 'outra sala no mesmo horário é permitida');
select format(:'marca', :'d1', :'r1', '2027-01-04 13:30Z', '2027-01-04 14:00Z') as sql \gset
:sql;
select pg_temp.expect_count('select count(*) from appointments', 3, 'consulta encostada na anterior é permitida');
select pg_temp.expect_error(format($q$update appointments set room_id=%L where dentist_id=%L$q$, :'r1', :'d2'), 'appointments_room_no_overlap', 'não troca para sala ocupada');
select pg_temp.expect_error(format(:'marca', :'d1', :'rx', '2027-01-05 13:00Z', '2027-01-05 13:30Z'), 'appointments_room_fkey', 'não usa sala de outro consultório');
-- Sem sala, dois dentistas no mesmo horário continuam permitidos
select format(:'marca', :'d1', null, '2027-01-06 13:00Z', '2027-01-06 13:30Z') as sql \gset
:sql;
select format(:'marca', :'d2', null, '2027-01-06 13:00Z', '2027-01-06 13:30Z') as sql \gset
:sql;
select pg_temp.expect_count('select count(*) from appointments where room_id is null', 2, 'sem sala não há conflito de sala');
-- Cancelar libera; reabrir com a sala já tomada é barrado
update appointments set status = 'cancelled' where dentist_id = :'d1' and starts_at = '2027-01-04 13:00Z';
select format(:'marca', :'d2', :'r1', '2027-01-04 12:45Z', '2027-01-04 13:15Z') as sql \gset
:sql;
select pg_temp.expect_error($q$update appointments set status = 'scheduled' where status = 'cancelled'$q$, 'appointments_room_no_overlap', 'não reabre se a sala foi ocupada');
reset role;

-- Pedido online
insert into booking_requests (clinic_id, dentist_id, starts_at, ends_at, full_name, phone)
  values (:'c1', :'d2', '2027-01-04 13:45Z', '2027-01-04 14:15Z', 'Joao', '11988887777') returning id as q1 \gset
insert into booking_requests (clinic_id, dentist_id, starts_at, ends_at, full_name, phone)
  values (:'c1', :'d2', '2027-01-07 13:00Z', '2027-01-07 13:30Z', 'Joao', '11988887777') returning id as q2 \gset
select pg_temp.as_user(:'b', 'recep@x.com');
select pg_temp.expect_error(format('select public.booking_approve(%L, %L)', :'q1', :'r1'), 'appointments_room_no_overlap', 'pedido não é aprovado em sala ocupada');
select pg_temp.expect_error(format('select public.booking_approve(%L, %L)', :'q1', :'rx'), 'appointments_room_fkey', 'pedido não usa sala de outro consultório');
select public.booking_approve(:'q1', :'r2');
select pg_temp.expect_count(format($q$select count(*) from appointments a join booking_requests r on r.appointment_id = a.id where r.id = %L and a.room_id = %L$q$, :'q1', :'r2'), 1, 'pedido aprovado com sala');
select public.booking_approve(:'q2');
select pg_temp.expect_count(format($q$select count(*) from appointments a join booking_requests r on r.appointment_id = a.id where r.id = %L and a.room_id is null$q$, :'q2'), 1, 'aprovar sem sala continua valendo');
reset role;

select pg_temp.as_user(:'a', 'dono@x.com');
select pg_temp.expect_error(format('delete from rooms where id = %L', :'r1'), 'sala_em_uso', 'sala com consultas não é excluída');
insert into rooms (clinic_id, name) values (:'c1', 'Sala 3');
select pg_temp.expect_count($q$with x as (delete from rooms where name = 'Sala 3' returning 1) select count(*) from x$q$, 1, 'sala sem consultas é excluída');
select pg_temp.expect_count($q$select count(*) from audit_log where entity = 'rooms'$q$, 4, 'salas ficam no registro de atividades');
select public.delete_clinic(:'c1', 'Salas 1');
reset role;
select pg_temp.expect_count(format($q$select (select count(*) from rooms where clinic_id = %L) + (select count(*) from appointments where clinic_id = %L)$q$, :'c1', :'c1'), 0, 'encerrar a conta apaga salas e consultas');
select 'TODOS OS TESTES DE SALAS PASSARAM' as resultado;
