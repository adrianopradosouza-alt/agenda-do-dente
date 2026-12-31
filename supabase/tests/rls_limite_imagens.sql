-- Teste dos limites das imagens (rodar num banco de teste novo, depois das migrações).
-- A = dona e dentista, B = recepção, C = outro consultório.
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
create or replace function pg_temp.expect_count(p_sql text, p_n bigint, p_label text) returns void language plpgsql as $$
declare n bigint; begin execute p_sql into n;
  if n is distinct from p_n then raise exception 'FALHOU: % (esperado %, veio %)', p_label, p_n, n; end if;
  raise notice 'OK %', p_label; end $$;
create or replace function pg_temp.up(p_path text, p_size bigint) returns text language sql as $$
  select format('insert into storage.objects (bucket_id, name, metadata) values (''exames'', %L, %L)', p_path,
    json_build_object('mimetype', 'image/jpeg', 'size', p_size))
$$;
create or replace function pg_temp.img(p_c uuid, p_p uuid, p_d uuid, p_path text) returns text language sql as $$
  select format('insert into clinical_images (clinic_id,patient_id,dentist_id,kind,taken_on,path,mime,bytes,dentist_name,dentist_cro) values (%L,%L,%L,''periapical'',current_date - 1,%L,''x'',1,''x'',''x'')', p_c, p_p, p_d, p_path)
$$;

\set a '00000000-0000-0000-0000-00000000000a'
\set b '00000000-0000-0000-0000-00000000000b'
\set c '00000000-0000-0000-0000-00000000000c'

select pg_temp.as_user(:'a', 'dono@x.com');
select public.create_clinic('Limite 1', 'Dra. Ana') as c1 \gset
insert into dentists (clinic_id, full_name, user_id, cro, cro_uf) values (:'c1', 'Dra. Ana', :'a', '12345', 'SP') returning id as d1 \gset
insert into patients (clinic_id, full_name) values (:'c1', 'João') returning id as p1 \gset
reset role;
insert into clinic_members (clinic_id, user_id, role, full_name, email) values (:'c1', :'b', 'reception', 'Bia', 'recep@x.com');
select pg_temp.as_user(:'c', 'outro@x.com');
select public.create_clinic('Limite 2', 'Dr. Carlos') as c2 \gset
insert into dentists (clinic_id, full_name, user_id, cro, cro_uf) values (:'c2', 'Dr. Carlos', :'c', '222', 'RJ') returning id as d2 \gset
insert into patients (clinic_id, full_name) values (:'c2', 'De outro') returning id as p2 \gset
reset role;

select pg_temp.expect_count($q$select file_size_limit from storage.buckets where id='exames'$q$, 5242880, 'cada arquivo tem até 5 MB');

\set dir :c1 '/' :p1 '/'
\set f1 :dir '11111111-1111-1111-1111-111111111111.jpg'
\set f2 :dir '22222222-2222-2222-2222-222222222222.jpg'
\set f3 :dir '33333333-3333-3333-3333-333333333333.jpg'
\set f4 :dir '44444444-4444-4444-4444-444444444444.jpg'
\set g1 :c2 '/' :p2 '/11111111-1111-1111-1111-111111111111.jpg'

-- Quase cheio: 2 GB menos 1000 bytes
select pg_temp.as_user(:'a', 'dono@x.com');
select pg_temp.up(:'f1', 2147482648) as q \gset
:q;
select pg_temp.img(:'c1', :'p1', :'d1', :'f1') as q \gset
:q;
select pg_temp.expect_count(format('select used from exam_storage_usage(%L)', :'c1'), 2147482648, 'soma o espaço do consultório');
select pg_temp.expect_count(format('select max from exam_storage_usage(%L)', :'c1'), 2147483648, 'total de 2 GB');

-- Passa do total: não entra na ficha, e o arquivo pode ser apagado
select pg_temp.up(:'f2', 1001) as q \gset
:q;
select pg_temp.expect_error(pg_temp.img(:'c1', :'p1', :'d1', :'f2'), 'espaco_cheio', 'envio que passa do total é recusado');
select pg_temp.expect_error(pg_temp.up(:'f3', 1), 'row-level security', 'com o espaço cheio o arquivo nem entra');
delete from storage.objects where name = :'f2';
select pg_temp.expect_count(format('select used from exam_storage_usage(%L)', :'c1'), 2147482648, 'arquivo recusado devolve o espaço');

-- Cabe exatamente
select pg_temp.up(:'f3', 1000) as q \gset
:q;
select pg_temp.img(:'c1', :'p1', :'d1', :'f3') as q \gset
:q;
select pg_temp.expect_error(pg_temp.up(:'f4', 1), 'row-level security', 'cheio: não entra mais nada');
select pg_temp.expect_count('select count(*) from clinical_images', 2, 'as imagens guardadas continuam na ficha');
select pg_temp.expect_error($q$select exam_storage_used('x')$q$, 'permission denied', 'a soma interna não é aberta');
reset role;

-- Um consultório cheio não atrapalha o outro, e ninguém de fora vê o uso
select pg_temp.as_user(:'c', 'outro@x.com');
select pg_temp.up(:'g1', 500) as q \gset
:q;
select pg_temp.img(:'c2', :'p2', :'d2', :'g1') as q \gset
:q;
select pg_temp.expect_count(format('select used from exam_storage_usage(%L)', :'c2'), 500, 'cada consultório tem a própria soma');
select pg_temp.expect_error(format('select * from exam_storage_usage(%L)', :'c1'), 'not_allowed', 'outro consultório não vê o uso');
reset role;
select pg_temp.as_user(:'b', 'recep@x.com');
select pg_temp.expect_error(format('select * from exam_storage_usage(%L)', :'c1'), 'not_allowed', 'recepção não vê o uso');
reset role;
select 'TODOS OS TESTES PASSARAM' as resultado;
