-- Teste das permissões de logo (rodar depois de rls_base.sql e rls_agenda.sql).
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
select id as c1 from public.clinics where name = 'Agenda 1' \gset
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'dono@x.com');
insert into storage.objects (bucket_id, name) values ('logos', :'c1' || '/logo.png');
select 'OK dono envia logo na pasta do consultório';
select pg_temp.expect_error($q$insert into storage.objects (bucket_id, name) values ('logos', 'qualquer/logo.png')$q$, 'pasta inválida recusada');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c', 'outro@x.com');
select pg_temp.expect_error(format($q$insert into storage.objects (bucket_id, name) values ('logos', %L)$q$, :'c1' || '/hack.png'), 'outro consultório não envia logo alheio');
select pg_temp.expect_error($q$update public.clinics set brand_color = 'vermelho'$q$, 'cor inválida recusada');
reset role;
