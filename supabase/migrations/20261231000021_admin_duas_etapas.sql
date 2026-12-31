-- Agenda do Dente: verificação em duas etapas no painel do administrador da plataforma (/admin).
--
-- Além da senha, o painel passa a pedir o código de 6 dígitos de um aplicativo autenticador. O código vale por
-- 12 horas em cada aparelho: a mesma conta fica aberta no consultório, então a entrada não pode valer para sempre.
-- Só muda o painel. A agenda, os pacientes e as contas dos consultórios continuam iguais.
--
-- Pode ser rodado mais de uma vez sem problema. Perdeu o celular? Veja docs/acesso-admin.md.

-- Situação de quem está logado:
--   'nao'    não é administrador da plataforma
--   'ativar' é, mas ainda não ligou o aplicativo autenticador
--   'codigo' é, e falta digitar o código (ou já passaram 12 horas)
--   'ok'     é, e digitou o código há menos de 12 horas
create or replace function public.platform_admin_access()
returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when not exists (select 1 from public.platform_admins a where a.user_id = (select auth.uid())) then 'nao'
    -- Conferir o aplicativo aqui, e não só na sessão, corta o acesso na hora quando ele é removido.
    when not exists (select 1 from auth.mfa_factors f
                     where f.user_id = (select auth.uid()) and f.factor_type = 'totp' and f.status = 'verified') then 'ativar'
    when auth.jwt() ->> 'aal' = 'aal2' and exists (
      select 1
      from jsonb_array_elements(case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]' end) m
      where m ->> 'method' = 'totp'
        and to_timestamp((m ->> 'timestamp')::double precision) > now() - interval '12 hours'
    ) then 'ok'
    else 'codigo'
  end;
$$;
revoke all on function public.platform_admin_access() from public, anon;
grant execute on function public.platform_admin_access() to authenticated;

-- Todas as funções admin_* já perguntam aqui antes de responder.
create or replace function public.is_platform_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.platform_admin_access() = 'ok';
$$;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;
