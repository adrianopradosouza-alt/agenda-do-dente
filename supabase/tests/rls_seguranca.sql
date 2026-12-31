-- Teste do encerramento de conta e do registro de aceites (rodar num banco de teste novo, depois das migrações).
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
create or replace function pg_temp.up(p_path text) returns text language sql as $$
  select format('insert into storage.objects (bucket_id, name, metadata) values (''exames'', %L, ''{"mimetype":"image/jpeg","size":1234}'')', p_path)
$$;

\set a '00000000-0000-0000-0000-00000000000a'
\set b '00000000-0000-0000-0000-00000000000b'
\set c '00000000-0000-0000-0000-00000000000c'
\set d '00000000-0000-0000-0000-00000000000d'

select pg_temp.as_user(:'a', 'dono@x.com');
select public.create_clinic('Fecha', 'Ana') as c1 \gset
insert into dentists (clinic_id, full_name, user_id, cro, cro_uf) values (:'c1', 'Ana', :'a', '1', 'SP');
insert into patients (clinic_id, full_name) values (:'c1', 'João') returning id as p1 \gset
reset role;
insert into clinic_members (clinic_id, user_id, role, full_name, email) values (:'c1', :'b', 'reception', 'Bia', 'recep@x.com');
select pg_temp.as_user(:'c', 'outro@x.com');
select public.create_clinic('Outro', 'Carlos') as c2 \gset
select :'c1' || '/' || :'p1' || '/11111111-1111-1111-1111-111111111111.jpg' as f1 \gset

-- Aceites
select pg_temp.as_user(:'a', 'dono@x.com');
select public.accept_legal(:'c1', '2026-12-31');
select public.accept_legal(:'c1', '2026-12-31');
select pg_temp.expect_count('select count(*) from legal_acceptances', 3, 'dono aceita os três documentos, sem repetir');
select pg_temp.expect_error(format('select public.accept_legal(%L, ''2026-12-31'')', :'c2'), 'not_allowed', 'não aceita por outro consultório');
select pg_temp.expect_error('insert into legal_acceptances (document, version) values (''termos'', ''2020-01-01'')', 'permission denied', 'aceite só pela função');
select pg_temp.as_user(:'b', 'recep@x.com');
select public.accept_legal(:'c1', '2026-12-31');
select pg_temp.expect_count('select count(*) from legal_acceptances', 2, 'recepção não aceita o contrato e só vê os próprios aceites');

-- Ninguém amplia o próprio acesso
reset role;
insert into clinic_members (clinic_id, user_id, role, full_name, email) values (:'c1', :'d', 'admin', 'Davi', 'admin@x.com');
select pg_temp.as_user(:'d', 'admin@x.com');
select pg_temp.expect_error(format('update clinic_members set role = ''dentist'' where user_id = %L', :'d'), 'not_allowed', 'admin não muda o próprio papel');
select pg_temp.expect_error(format('update dentists set user_id = %L', :'d'), 'ligar_proprio_login', 'admin não liga o próprio login a um dentista');
select pg_temp.expect_error(format('insert into dentists (clinic_id, full_name, user_id) values (%L, ''D'', %L)', :'c1', :'d'), 'ligar_proprio_login', 'nem cria um dentista para si');
select pg_temp.expect_error(format('update clinic_members set clinic_id = %L where user_id = %L', :'c2', :'d'), 'cannot_move_member', 'ninguém passa para outro consultório');
update clinic_members set role = 'dentist' where user_id = :'b';
select pg_temp.expect_count('select count(*) from clinic_members where role = ''dentist''', 1, 'admin ainda muda o papel dos outros');
update clinic_members set role = 'reception' where user_id = :'b';
select pg_temp.as_user(:'a', 'dono@x.com');
insert into dentists (clinic_id, full_name, user_id) values (:'c1', 'Davi', :'d');
select pg_temp.expect_count(format('select count(*) from dentists where user_id = %L', :'d'), 1, 'o dono liga o login do admin');

-- Registro de acesso
select public.log_access('203.0.113.7');
select public.log_access('texto qualquer');
select pg_temp.expect_error('select 1 from access_log', 'permission denied', 'registro de acesso não é lido pelo sistema');
reset role;
select pg_temp.expect_count('select count(*) from access_log where ip is not null', 1, 'IP inválido não quebra o acesso');

-- Encerramento com um arquivo que sobrou
select pg_temp.as_user(:'a', 'dono@x.com');
select pg_temp.up(:'f1') as q \gset
:q;
select pg_temp.expect_count('select count(*) from closed_exam_files()', 0, 'conta aberta não tem nada a limpar');
select public.delete_clinic(:'c1', 'Fecha');
select pg_temp.as_user(:'c', 'outro@x.com');
select pg_temp.expect_count('select count(*) from storage.objects', 0, 'outro consultório não vê exame de conta encerrada');
delete from storage.objects;
select pg_temp.expect_count('select count(*) from closed_exam_files()', 0, 'outro consultório não lista o que sobrou');
select pg_temp.expect_error('select 1 from clinic_closures', 'permission denied', 'encerramentos não são lidos direto');
select pg_temp.as_user(:'b', 'recep@x.com');
select pg_temp.expect_count('select count(*) from storage.objects', 0, 'ex-recepção também não vê');
select pg_temp.as_user(:'a', 'dono@x.com');
select pg_temp.expect_count('select count(*) from closed_exam_files()', 1, 'quem encerrou vê o que falta apagar');
delete from storage.objects;
select pg_temp.expect_count('select count(*) from closed_exam_files()', 0, 'e consegue apagar');
select pg_temp.expect_count('select count(*) from legal_acceptances', 3, 'a prova do aceite continua depois do encerramento');
