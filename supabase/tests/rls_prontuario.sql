-- Teste do prontuário (rodar num banco de teste novo, depois das migrações).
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
\set c '00000000-0000-0000-0000-00000000000c'
\set d '00000000-0000-0000-0000-00000000000d'

select pg_temp.as_user(:'a', 'dono@x.com');
select public.create_clinic('Prontuario 1', 'Dra. Ana') as c1 \gset
insert into dentists (clinic_id, full_name, user_id) values (:'c1', 'Dra. Ana', :'a') returning id as d1 \gset
insert into dentists (clinic_id, full_name, cro, cro_uf) values (:'c1', 'Dr. Sem Login', '999', 'SP') returning id as d2 \gset
insert into patients (clinic_id, full_name) values (:'c1', 'João') returning id as p1 \gset
insert into patients (clinic_id, full_name) values (:'c1', 'Sem prontuário') returning id as p2 \gset
reset role;
insert into clinic_members (clinic_id, user_id, role, full_name, email) values
  (:'c1', :'b', 'reception', 'Bia', 'recep@x.com'), (:'c1', :'d', 'admin', 'Davi', 'admin@x.com');
select pg_temp.as_user(:'c', 'outro@x.com');
select public.create_clinic('Prontuario 2', 'Dr. Carlos') as c2 \gset
insert into dentists (clinic_id, full_name, user_id, cro, cro_uf) values (:'c2', 'Dr. Carlos', :'c', '222', 'RJ') returning id as d3 \gset
insert into patients (clinic_id, full_name) values (:'c2', 'De outro') returning id as p3 \gset
reset role;

-- Dentista
select pg_temp.as_user(:'a', 'dono@x.com');
select format($q$insert into clinical_entries (clinic_id,patient_id,dentist_id,kind,entry_date,description,dentist_name,dentist_cro) values (%L,%L,%L,'evolution',current_date - 1,'texto secreto','Falso','CRO-XX 0') $q$, :'c1', :'p1', :'d1') as ins \gset
select pg_temp.expect_error(:'ins', 'cro_obrigatorio', 'sem CRO não registra');
update dentists set cro = '12345', cro_uf = 'SP' where id = :'d1';
insert into clinical_entries (clinic_id,patient_id,dentist_id,kind,entry_date,description,dentist_name,dentist_cro)
  values (:'c1', :'p1', :'d1', 'evolution', current_date - 1, 'texto secreto', 'Falso', 'CRO-XX 0') returning id as e1 \gset
select pg_temp.expect_count(format($q$select count(*) from clinical_entries where id=%L and dentist_name='Dra. Ana' and dentist_cro='CRO-SP 12345' and created_by=%L$q$, :'e1', :'a'), 1, 'autoria vem do banco, não do navegador');
select pg_temp.expect_error(format($q$insert into clinical_entries (clinic_id,patient_id,dentist_id,kind,entry_date,description) values (%L,%L,%L,'evolution',current_date - 1,'x')$q$, :'c1', :'p1', :'d2'), 'not_allowed', 'não registra em nome de outro dentista');
select pg_temp.expect_error(format($q$insert into clinical_entries (clinic_id,patient_id,dentist_id,kind,entry_date,description) values (%L,%L,%L,'evolution',current_date - 1,'x')$q$, :'c1', :'p3', :'d1'), 'foreign key', 'não registra em paciente de outro consultório');
select pg_temp.expect_error(format($q$insert into clinical_entries (clinic_id,patient_id,dentist_id,kind,entry_date,description) values (%L,%L,%L,'evolution',current_date + 3,'x')$q$, :'c1', :'p1', :'d1'), 'data_futura', 'data futura recusada');
select pg_temp.expect_error($q$update clinical_entries set description = 'x'$q$, 'permission denied', 'registro não pode ser editado');
select pg_temp.expect_error($q$delete from clinical_entries$q$, 'permission denied', 'registro não pode ser apagado');
insert into clinical_entries (clinic_id,patient_id,dentist_id,kind,entry_date,description,amends_id,amend_reason)
  values (:'c1', :'p1', :'d1', 'evolution', current_date - 1, 'corrigido', :'e1', 'dente errado');
select pg_temp.expect_count('select count(*) from clinical_entries', 2, 'correção mantém o original');
insert into clinical_anamneses (clinic_id,patient_id,dentist_id,allergies) values (:'c1', :'p1', :'d1', 'penicilina');

-- Receitas e atestados
select pg_temp.expect_error(format($q$insert into clinical_documents (clinic_id,patient_id,dentist_id,kind,content) values (%L,%L,%L,'leave','{"days":2}')$q$, :'c1', :'p1', :'d1'), 'consultorio_incompleto', 'sem endereço do consultório não emite');
update clinics set address = 'Rua A, 1', phone = '1133334444' where id = :'c1';
select pg_temp.expect_error(format($q$insert into clinical_documents (clinic_id,patient_id,dentist_id,kind,content) values (%L,%L,%L,'antimicrobial','{"items":[{"name":"x"}]}')$q$, :'c1', :'p1', :'d1'), 'paciente_incompleto', 'antimicrobiano exige idade e sexo');
select pg_temp.expect_error(format($q$insert into clinical_documents (clinic_id,patient_id,dentist_id,kind,content) values (%L,%L,%L,'prescription','{"items":[]}')$q$, :'c1', :'p1', :'d1'), 'receita_vazia', 'receita vazia recusada');
select pg_temp.expect_error(format($q$insert into clinical_documents (clinic_id,patient_id,dentist_id,kind,content) values (%L,%L,%L,'leave','{"days":2,"cid":"K04.0"}')$q$, :'c1', :'p1', :'d1'), 'cid_sem_autorizacao', 'CID sem autorização recusado');
update patients set birth_date = '1990-05-01', sex = 'M' where id = :'p1';
insert into clinical_documents (clinic_id,patient_id,dentist_id,kind,content) values (:'c1', :'p1', :'d1', 'antimicrobial', '{"items":[{"name":"x"}]}') returning id as doc \gset
update patients set full_name = 'João Mudou' where id = :'p1';
select pg_temp.expect_count($q$select count(*) from clinical_documents where snapshot->'patient'->>'full_name' = 'João'$q$, 1, 'documento guarda os dados da emissão');
select pg_temp.expect_error($q$update clinical_documents set content = '{}'$q$, 'permission denied', 'documento não pode ser editado');
reset role;

-- Recepção e admin que não é dentista: não veem, não escrevem, não cancelam
select pg_temp.as_user(:'b', 'recep@x.com');
select pg_temp.expect_count('select (select count(*) from clinical_entries)+(select count(*) from clinical_documents)+(select count(*) from clinical_anamneses)', 0, 'recepção não vê prontuário');
select pg_temp.expect_error(:'ins', 'not_allowed', 'recepção não registra');
select pg_temp.expect_error(format($q$select cancel_clinical_document(%L,'x')$q$, :'doc'), 'not_allowed', 'recepção não cancela');
select pg_temp.expect_count('select count(*) from patients', 2, 'recepção continua vendo os pacientes');
reset role;
select pg_temp.as_user(:'d', 'admin@x.com');
select pg_temp.expect_count('select (select count(*) from clinical_entries)+(select count(*) from clinical_documents)+(select count(*) from clinical_anamneses)', 0, 'admin não dentista não vê prontuário');
select pg_temp.expect_error(format('delete from patients where id=%L', :'p1'), 'prontuario_guarda_legal', 'paciente com prontuário não é excluído');
delete from patients where id = :'p2';
select pg_temp.expect_count('select count(*) from patients', 1, 'paciente sem prontuário pode ser excluído');
select pg_temp.expect_count($q$select count(*) from audit_log where entity='clinical_entries' and action='insert'$q$, 2, 'registros aparecem no log de atividades');
select pg_temp.expect_count($q$select count(*) from audit_log where details::text like '%secreto%'$q$, 0, 'log não guarda conteúdo clínico');
reset role;
select pg_temp.as_user(:'c', 'outro@x.com');
select pg_temp.expect_count('select (select count(*) from clinical_entries)+(select count(*) from clinical_documents)+(select count(*) from clinical_anamneses)', 0, 'outro consultório não vê prontuário');
reset role;
select set_config('request.jwt.claims', '', false);
set role anon;
select pg_temp.expect_error('select count(*) from clinical_entries', 'permission denied', 'anônimo não lê prontuário');
reset role;

select pg_temp.as_user(:'a', 'dono@x.com');
select pg_temp.expect_error(format($q$select cancel_clinical_document(%L,' ')$q$, :'doc'), 'campos_obrigatorios', 'cancelar exige motivo');
select public.cancel_clinical_document(:'doc', 'dose errada');
select pg_temp.expect_count('select count(*) from clinical_documents where cancelled_at is not null', 1, 'documento cancelado continua guardado');
delete from dentists where id = :'d1';
select pg_temp.expect_count($q$select count(*) from clinical_entries where dentist_name = 'Dra. Ana'$q$, 2, 'excluir o dentista não apaga os registros');
reset role;

-- Depois de 20 anos a exclusão é liberada.
update clinical_entries set created_at = now() - interval '21 years';
update clinical_anamneses set created_at = now() - interval '21 years';
update clinical_documents set created_at = now() - interval '21 years';
begin;
select pg_temp.as_user(:'a', 'dono@x.com');
delete from patients where id = :'p1';
select pg_temp.expect_count('select (select count(*) from patients)+(select count(*) from clinical_entries)', 0, 'após 20 anos pode excluir');
rollback;
reset role;
update clinical_entries set created_at = now();
select pg_temp.as_user(:'a', 'dono@x.com');
select public.delete_clinic(:'c1', 'Prontuario 1');
reset role;
select pg_temp.expect_count(format('select count(*) from clinical_entries where clinic_id=%L', :'c1'), 0, 'dono pode encerrar o consultório');
select 'TODOS OS TESTES PASSARAM' as resultado;
