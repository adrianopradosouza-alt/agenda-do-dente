-- Teste do painel do administrador (rodar num banco de teste novo, depois das migrações).
-- A = dono de consultório, C = administrador da plataforma.
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(p uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'email', p_email)::text, false);
  execute 'set role authenticated';
end $$;
-- Administrador da plataforma entra com a senha e com o código do aplicativo (migração 20261231000021).
create or replace function pg_temp.as_admin(p uuid, p_email text, p_code_age interval default '1 minute') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'email', p_email, 'aal', 'aal2', 'amr', json_build_array(
    json_build_object('method', 'totp', 'timestamp', extract(epoch from now() - p_code_age)::bigint),
    json_build_object('method', 'password', 'timestamp', extract(epoch from now() - interval '30 days')::bigint)))::text, false);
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
create or replace function pg_temp.ok(p boolean, p_label text) returns void language plpgsql as $$
begin
  if p is not true then raise exception 'FALHOU: %', p_label; end if;
  raise notice 'OK %', p_label;
end $$;
\set a '00000000-0000-0000-0000-00000000000a'
\set c '00000000-0000-0000-0000-00000000000c'
insert into public.platform_admins values (:'c') on conflict do nothing;

select pg_temp.as_user(:'a', 'dono@x.com');
select public.create_clinic('Painel 1', 'Dra. Ana') as c1 \gset
insert into patients (clinic_id, full_name, phone) values (:'c1', 'Paciente Sigiloso', '11999990000');

-- Dono de consultório não acessa nada do painel
select pg_temp.expect_error('select public.admin_clinics()', 'not_allowed', 'dono não lista consultórios');
select pg_temp.expect_error(format('select public.admin_clinic_team(%L)', :'c1'), 'not_allowed', 'dono não usa a equipe do painel');
select pg_temp.expect_error('select public.admin_payments()', 'not_allowed', 'dono não vê pagamentos');
select pg_temp.expect_error(format($q$select public.admin_register_payment(%L,'monthly',4700,'pix',current_date,current_date+30,null)$q$, :'c1'), 'not_allowed', 'dono não registra pagamento');
select pg_temp.expect_error('select public.admin_void_payment(gen_random_uuid())', 'not_allowed', 'dono não cancela pagamento');
select pg_temp.expect_error('select * from public.platform_payments', 'permission denied', 'dono não lê a tabela de pagamentos');
select pg_temp.expect_error('select * from public.platform_clinic_notes', 'permission denied', 'dono não lê as anotações internas');
select pg_temp.expect_error('select billing_notes from public.clinics', 'does not exist', 'anotações saíram da tabela do consultório');
reset role;

-- Visitante sem login
set role anon;
select pg_temp.expect_error('select public.platform_admin_access()', 'permission denied', 'visitante não consulta a situação de administrador');
select pg_temp.expect_error('select public.admin_clinics()', 'permission denied', 'visitante não chama o painel');
reset role;

-- Administrador da plataforma sem a segunda etapa: a senha sozinha não abre o painel
select pg_temp.as_user(:'a', 'dono@x.com');
select pg_temp.ok(public.platform_admin_access() = 'nao', 'dono não é administrador da plataforma');
reset role;
select pg_temp.as_admin(:'a', 'dono@x.com');
select pg_temp.ok(public.platform_admin_access() = 'nao' and not public.is_platform_admin(), 'código do aplicativo não transforma dono em administrador');
reset role;
select pg_temp.as_admin(:'c', 'admin@x.com');
select pg_temp.ok(public.platform_admin_access() = 'ativar', 'sem aplicativo ligado, precisa ativar');
select pg_temp.expect_error('select public.admin_clinics()', 'not_allowed', 'sem aplicativo ligado, o painel não responde');
reset role;
insert into auth.mfa_factors (id, user_id, factor_type, status, secret, created_at, updated_at)
  values ('00000000-0000-0000-0000-0000000000f1', :'c', 'totp', 'verified', 'X', now(), now()) on conflict do nothing;
select pg_temp.as_user(:'c', 'admin@x.com');
select pg_temp.ok(public.platform_admin_access() = 'codigo', 'só com a senha, falta o código');
select pg_temp.expect_error('select public.admin_clinics()', 'not_allowed', 'só com a senha, não lista consultórios');
select pg_temp.expect_error(format($q$select public.admin_register_payment(%L,'monthly',4700,'pix',current_date,current_date+30,null)$q$, :'c1'), 'not_allowed', 'só com a senha, não registra pagamento');
select pg_temp.expect_error(format($q$select public.admin_set_billing(%L,'active',current_date,null,null)$q$, :'c1'), 'not_allowed', 'só com a senha, não muda o acesso');
reset role;
select pg_temp.as_admin(:'c', 'admin@x.com', '12 hours 1 minute');
select pg_temp.ok(public.platform_admin_access() = 'codigo', 'depois de 12 horas, pede o código de novo');
select pg_temp.expect_error('select public.admin_clinics()', 'not_allowed', 'código vencido não abre o painel');
reset role;
select pg_temp.as_admin(:'c', 'admin@x.com', '11 hours 50 minutes');
select pg_temp.ok(public.platform_admin_access() = 'ok', 'código vale por 12 horas');
reset role;

-- Administrador da plataforma, com senha e código
select pg_temp.as_admin(:'c', 'admin@x.com');
select pg_temp.ok(public.admin_clinics()::text not like '%Sigiloso%', 'painel não mostra nome de paciente');
select pg_temp.ok((public.admin_clinics(:'c1')->0->>'patients')::int = 1, 'painel mostra só a quantidade de pacientes');
select pg_temp.ok(jsonb_array_length(public.admin_clinic_team(:'c1')) = 1, 'painel mostra a equipe');
select pg_temp.ok((select count(*) from public.patients) = 0, 'administrador não lê pacientes de outros consultórios');
select public.admin_set_billing(:'c1', 'trial', current_date + 3, null, ' Liga em janeiro ');
select pg_temp.ok(public.admin_clinics(:'c1')->0->>'notes' = 'Liga em janeiro', 'anotação salva');
select public.admin_register_payment(:'c1', 'monthly', 4700, 'pix', current_date, current_date + 30, null) as p1 \gset
select public.admin_register_payment(:'c1', 'yearly', 47000, 'card', current_date, current_date + 395, 'anual') as p2 \gset
select pg_temp.ok(c->>'plan_status' = 'active' and (c->>'paid_until')::date = current_date + 395, 'pagamento libera o acesso')
  from (select public.admin_clinics(:'c1')->0 as c) x;
select pg_temp.expect_error(format($q$select public.admin_register_payment(%L,'monthly',0,'pix',current_date,current_date+30,null)$q$, :'c1'), 'amount_cents', 'valor zero recusado');
select pg_temp.expect_error(format($q$select public.admin_register_payment(%L,'monthly',4700,'pix',current_date,current_date-1,null)$q$, :'c1'), 'vencimento_invalido', 'vencimento antes do pagamento recusado');
select pg_temp.ok(not public.admin_void_payment(:'p1'), 'cancelar pagamento antigo não mexe no vencimento');
select pg_temp.ok((public.admin_clinics(:'c1')->0->>'paid_until')::date = current_date + 395, 'vencimento mantido');
select pg_temp.ok(public.admin_void_payment(:'p2'), 'cancelar o último pagamento devolve a situação anterior');
select pg_temp.ok(c->>'plan_status' = 'trial' and c->>'paid_until' is null, 'sem pagamentos válidos, volta ao teste')
  from (select public.admin_clinics(:'c1')->0 as c) x;
select pg_temp.expect_error(format('select public.admin_void_payment(%L)', :'p2'), 'nao_encontrado', 'pagamento já cancelado não cancela de novo');
reset role;

-- Consultório apagado: o histórico financeiro fica
select pg_temp.as_user(:'a', 'dono@x.com');
select public.delete_clinic(:'c1', 'Painel 1');
reset role;
select pg_temp.as_admin(:'c', 'admin@x.com');
select pg_temp.ok((select count(*) from jsonb_array_elements(public.admin_payments()) e where e->>'clinic_name' = 'Painel 1') = 2, 'pagamentos continuam no histórico');
reset role;
select 'TODOS OS TESTES PASSARAM' as resultado;
