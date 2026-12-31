-- Teste das imagens do paciente (rodar num banco de teste novo, depois das migrações).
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
create or replace function pg_temp.up(p_path text) returns text language sql as $$
  select format('insert into storage.objects (bucket_id, name, metadata) values (''exames'', %L, ''{"mimetype":"image/jpeg","size":1234}'')', p_path)
$$;
create or replace function pg_temp.img(p_c uuid, p_p uuid, p_d uuid, p_path text, p_teeth text default '{36}', p_day date default current_date - 1) returns text language sql as $$
  select format('insert into clinical_images (clinic_id,patient_id,dentist_id,kind,taken_on,teeth,path,mime,bytes,dentist_name,dentist_cro) values (%L,%L,%L,''periapical'',%L,%L,%L,''text/html'',1,''Falso'',''x'')', p_c, p_p, p_d, p_day, p_teeth, p_path)
$$;

\set a '00000000-0000-0000-0000-00000000000a'
\set b '00000000-0000-0000-0000-00000000000b'
\set c '00000000-0000-0000-0000-00000000000c'
\set d '00000000-0000-0000-0000-00000000000d'
\set f '11111111-1111-1111-1111-111111111111.jpg'
\set g '22222222-2222-2222-2222-222222222222.jpg'

select pg_temp.as_user(:'a', 'dono@x.com');
select public.create_clinic('Imagens 1', 'Dra. Ana') as c1 \gset
insert into dentists (clinic_id, full_name, user_id, cro, cro_uf) values (:'c1', 'Dra. Ana', :'a', '12345', 'SP') returning id as d1 \gset
insert into patients (clinic_id, full_name) values (:'c1', 'João') returning id as p1 \gset
insert into patients (clinic_id, full_name) values (:'c1', 'Maria') returning id as p2 \gset
reset role;
insert into clinic_members (clinic_id, user_id, role, full_name, email) values
  (:'c1', :'b', 'reception', 'Bia', 'recep@x.com'), (:'c1', :'d', 'admin', 'Davi', 'admin@x.com');
select pg_temp.as_user(:'c', 'outro@x.com');
select public.create_clinic('Imagens 2', 'Dr. Carlos') as c2 \gset
insert into dentists (clinic_id, full_name, user_id, cro, cro_uf) values (:'c2', 'Dr. Carlos', :'c', '222', 'RJ');
insert into patients (clinic_id, full_name) values (:'c2', 'De outro') returning id as p3 \gset
reset role;
select pg_temp.expect_count($q$select count(*) from storage.buckets where id='exames' and not public$q$, 1, 'bucket é privado');

\set file :c1 '/' :p1 '/' :f
\set orphan :c1 '/' :p1 '/' :g

-- Dentista
select pg_temp.as_user(:'a', 'dono@x.com');
select pg_temp.expect_error(pg_temp.img(:'c1', :'p1', :'d1', :'file'), 'imagem_nao_enviada', 'sem arquivo enviado não registra');
select pg_temp.up(:'file') as q \gset
:q;
select pg_temp.up(:'orphan') as q \gset
:q;
select pg_temp.expect_error(pg_temp.up(:'c1' || '/' || :'p3' || '/' || :'f'), 'row-level security', 'não envia para paciente de outro consultório');
select pg_temp.expect_error(pg_temp.up(:'c2' || '/' || :'p3' || '/' || :'f'), 'row-level security', 'não envia para pasta de outro consultório');
select pg_temp.expect_error(pg_temp.up(:'c1' || '/' || :'p1' || '/nome.jpg'), 'row-level security', 'nome fora do padrão recusado');
select pg_temp.expect_error(pg_temp.img(:'c1', :'p2', :'d1', :'file'), 'imagem_nao_enviada', 'arquivo de um paciente não entra na ficha de outro');
select pg_temp.expect_error(pg_temp.img(:'c1', :'p1', :'d1', :'file', '{99}'), 'teeth', 'dente inexistente recusado');
select pg_temp.expect_error(pg_temp.img(:'c1', :'p1', :'d1', :'file', '{36}', current_date + 3), 'data_futura', 'data futura recusada');
select pg_temp.img(:'c1', :'p1', :'d1', :'file') as q \gset
:q;
select pg_temp.expect_count($q$select count(*) from clinical_images where dentist_name='Dra. Ana' and mime='image/jpeg' and bytes=1234$q$, 1, 'autoria, tipo e tamanho vêm do banco');
select pg_temp.expect_error($q$update clinical_images set notes='x'$q$, 'permission denied', 'imagem não é editada');
select pg_temp.expect_error($q$delete from clinical_images$q$, 'permission denied', 'imagem não é apagada');
with x as (delete from storage.objects where bucket_id='exames' returning name) select count(*) as n from x \gset
select pg_temp.expect_count(format('select %s', :'n'), 1, 'só o arquivo sem registro pode ser apagado');
select pg_temp.expect_count(format('select count(*) from storage.objects where name=%L', :'file'), 1, 'arquivo da ficha continua guardado');
select id as i1 from clinical_images \gset
reset role;

-- Recepção, admin que não é dentista, outro consultório e anônimo
select pg_temp.as_user(:'b', 'recep@x.com');
select pg_temp.expect_count($q$select (select count(*) from clinical_images)+(select count(*) from storage.objects where bucket_id='exames')$q$, 0, 'recepção não vê imagens nem arquivos');
select pg_temp.expect_error(pg_temp.up(:'orphan'), 'row-level security', 'recepção não envia');
select pg_temp.expect_error(format($q$select void_clinical_image(%L,'x')$q$, :'i1'), 'not_allowed', 'recepção não retira');
reset role;
select pg_temp.as_user(:'d', 'admin@x.com');
select pg_temp.expect_count($q$select (select count(*) from clinical_images)+(select count(*) from storage.objects where bucket_id='exames')$q$, 0, 'admin não dentista não vê');
select pg_temp.expect_error(format('delete from patients where id=%L', :'p1'), 'prontuario_guarda_legal', 'paciente com imagem não é excluído');
reset role;
select pg_temp.as_user(:'c', 'outro@x.com');
select pg_temp.expect_count($q$select (select count(*) from clinical_images)+(select count(*) from storage.objects where bucket_id='exames')$q$, 0, 'outro consultório não vê');
reset role;
select set_config('request.jwt.claims', '', false);
set role anon;
select pg_temp.expect_error('select count(*) from clinical_images', 'permission denied', 'anônimo não lê');
select pg_temp.expect_count($q$select count(*) from storage.objects where bucket_id='exames'$q$, 0, 'anônimo não vê arquivos');
reset role;

-- Retirar
select pg_temp.as_user(:'a', 'dono@x.com');
select pg_temp.expect_error(format($q$select void_clinical_image(%L,' ')$q$, :'i1'), 'campos_obrigatorios', 'retirar exige motivo');
select public.void_clinical_image(:'i1', 'paciente errado');
select pg_temp.expect_count('select count(*) from clinical_images where voided_at is not null', 1, 'imagem retirada continua guardada');
select pg_temp.expect_error(format($q$select void_clinical_image(%L,'x')$q$, :'i1'), 'imagem_ja_retirada', 'não retira duas vezes');

-- Encerrar o consultório libera a limpeza dos arquivos
select public.delete_clinic(:'c1', 'Imagens 1');
with x as (delete from storage.objects where bucket_id='exames' returning name) select count(*) as n from x \gset
select pg_temp.expect_count(format('select %s', :'n'), 1, 'arquivos de consultório encerrado podem ser apagados');
reset role;
select 'TODOS OS TESTES PASSARAM' as resultado;
