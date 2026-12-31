-- Teste do pedido online com telefone já cadastrado (rodar num banco de teste novo, depois das migrações).
-- A = dona do consultório.
\set ON_ERROR_STOP 1
create or replace function pg_temp.ok(p boolean, p_label text) returns void language plpgsql as $$
begin
  if p is not true then raise exception 'FALHOU: %', p_label; end if;
  raise notice 'OK %', p_label;
end $$;
-- Cria o pedido direto na tabela e aprova como a dona; devolve o paciente da consulta.
create or replace function pg_temp.approve(p_clinic uuid, p_dentist uuid, p_n int, p_name text, p_phone text) returns uuid
language plpgsql as $$
declare v_id uuid; v_appt uuid; v_patient uuid;
begin
  reset role;
  insert into public.booking_requests (clinic_id, dentist_id, starts_at, ends_at, full_name, phone)
  values (p_clinic, p_dentist, date '2030-03-12' + time '09:00' + make_interval(hours => p_n),
          date '2030-03-12' + time '09:30' + make_interval(hours => p_n), p_name, p_phone) returning id into v_id;
  set role authenticated;
  v_appt := public.booking_approve(v_id);
  select patient_id into v_patient from public.appointments where id = v_appt;
  return v_patient;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","email":"dono@x.com"}', false);
set role authenticated;
select public.create_clinic('Família', 'Dra. Ana') as c \gset
select pg_temp.ok((select trial_ends_on from clinics where id = :'c') = (now() at time zone 'America/Sao_Paulo')::date + 14, 'teste de 14 dias pela data de Brasília');
insert into dentists (clinic_id, full_name) values (:'c', 'Dra. Ana') returning id as d \gset
insert into patients (clinic_id, full_name, phone) values (:'c', 'João da Silva', '11988887777') returning id as joao \gset

select pg_temp.ok(pg_temp.approve(:'c', :'d', 0, 'Laura da Silva', '11988887777') <> :'joao', 'filha com o mesmo celular ganha cadastro próprio');
select pg_temp.ok(pg_temp.approve(:'c', :'d', 1, 'joao silva', '11988887777') = :'joao', 'mesmo nome sem acento usa o cadastro existente');
select pg_temp.ok(pg_temp.approve(:'c', :'d', 2, 'JOÃO DA SILVA', '5511988887777') = :'joao', 'número com 55 usa o cadastro existente');
select pg_temp.ok(pg_temp.approve(:'c', :'d', 3, 'João da Silva', '11900001111') <> :'joao', 'outro celular ganha cadastro próprio');
select pg_temp.ok((select count(*) from patients where clinic_id = :'c') = 3, 'nenhum cadastro repetido');
reset role;
select 'TODOS OS TESTES PASSARAM' as resultado;
