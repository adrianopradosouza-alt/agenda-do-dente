-- Agenda do Dente: página de controle do administrador da plataforma.
-- Registro de pagamentos, ficha de cada consultório e anotações internas.
-- O administrador vê números de uso e a equipe, nunca nomes ou dados de pacientes.
-- Este arquivo pode ser rodado mais de uma vez sem problema.

-- ---------------------------------------------------------------------------
-- Pagamentos recebidos dos consultórios
-- ---------------------------------------------------------------------------
create table if not exists public.platform_payments (
  id uuid primary key default gen_random_uuid(),
  -- O pagamento continua no histórico financeiro mesmo se o consultório for apagado.
  clinic_id uuid references public.clinics(id) on delete set null,
  clinic_name text not null,
  plan text not null check (plan in ('monthly', 'yearly')),
  amount_cents int not null check (amount_cents between 1 and 10000000),
  method text not null check (method in ('pix', 'card', 'boleto', 'transfer', 'cash', 'other')),
  paid_on date not null,
  covers_until date not null,
  notes text check (char_length(notes) <= 500),
  -- Situação anterior, para desfazer um registro feito por engano.
  previous_status text not null,
  previous_until date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  voided_at timestamptz
);
create index if not exists platform_payments_clinic_idx on public.platform_payments(clinic_id, created_at desc);
create index if not exists platform_payments_paid_idx on public.platform_payments(paid_on desc);

alter table public.platform_payments enable row level security;
-- Sem políticas: só as funções abaixo leem e gravam.
revoke all on public.platform_payments from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Anotações internas: saem da tabela do consultório, que a equipe dele pode ler.
-- ---------------------------------------------------------------------------
create table if not exists public.platform_clinic_notes (
  clinic_id uuid primary key references public.clinics(id) on delete cascade,
  notes text not null,
  updated_at timestamptz not null default now()
);
alter table public.platform_clinic_notes enable row level security;
revoke all on public.platform_clinic_notes from anon, authenticated;

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'clinics' and column_name = 'billing_notes') then
    insert into public.platform_clinic_notes (clinic_id, notes)
    select id, billing_notes from public.clinics where nullif(trim(billing_notes), '') is not null
    on conflict (clinic_id) do nothing;
    alter table public.clinics drop column billing_notes;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Consultas do painel
-- ---------------------------------------------------------------------------

-- Um consultório (p_clinic) ou todos (null), com uso e último pagamento.
create or replace function public.admin_clinics(p_clinic uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id,
      'name', c.name,
      'phone', c.phone,
      'created_at', c.created_at,
      'plan_status', c.plan_status,
      'trial_ends_on', c.trial_ends_on,
      'paid_until', c.paid_until,
      'booking_enabled', c.booking_enabled,
      'notes', (select n.notes from public.platform_clinic_notes n where n.clinic_id = c.id),
      'owner_name', o.full_name,
      'owner_email', o.email,
      'members', (select count(*) from public.clinic_members m where m.clinic_id = c.id),
      'dentists', (select count(*) from public.dentists d where d.clinic_id = c.id and d.active),
      'patients', (select count(*) from public.patients p where p.clinic_id = c.id),
      'appointments_30d', (select count(*) from public.appointments a
                           where a.clinic_id = c.id and a.created_at > now() - interval '30 days'),
      -- Último uso pela equipe (as alterações feitas por você não contam).
      'last_activity_at', (select max(l.created_at) from public.audit_log l
                           where l.clinic_id = c.id
                             and l.user_id in (select m.user_id from public.clinic_members m where m.clinic_id = c.id)),
      'last_payment', (select jsonb_build_object('plan', p.plan, 'amount_cents', p.amount_cents, 'paid_on', p.paid_on)
                       from public.platform_payments p
                       where p.clinic_id = c.id and p.voided_at is null
                       order by p.created_at desc limit 1)
    ) order by c.created_at desc)
    from public.clinics c
    left join public.clinic_members o on o.clinic_id = c.id and o.role = 'owner'
    where p_clinic is null or c.id = p_clinic
  ), '[]'::jsonb);
end;
$$;

-- Equipe de um consultório (nome, e-mail e papel).
create or replace function public.admin_clinic_team(p_clinic uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('full_name', m.full_name, 'email', m.email, 'role', m.role)
                     order by m.role, m.created_at)
    from public.clinic_members m where m.clinic_id = p_clinic
  ), '[]'::jsonb);
end;
$$;

-- Pagamentos de um consultório ou de um período (p_from até p_to, inclusive).
create or replace function public.admin_payments(
  p_clinic uuid default null, p_from date default null, p_to date default null
)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'clinic_id', p.clinic_id, 'clinic_name', coalesce(c.name, p.clinic_name),
      'plan', p.plan, 'amount_cents', p.amount_cents, 'method', p.method, 'paid_on', p.paid_on,
      'covers_until', p.covers_until, 'notes', p.notes, 'voided', p.voided_at is not null
    ) order by p.paid_on desc, p.created_at desc)
    from public.platform_payments p
    left join public.clinics c on c.id = p.clinic_id
    where (p_clinic is null or p.clinic_id = p_clinic)
      and (p_from is null or p.paid_on >= p_from)
      and (p_to is null or p.paid_on <= p_to)
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Ações do painel
-- ---------------------------------------------------------------------------

-- Registra um pagamento e libera o acesso até p_covers_until.
create or replace function public.admin_register_payment(
  p_clinic uuid, p_plan text, p_amount_cents int, p_method text,
  p_paid_on date, p_covers_until date, p_notes text
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  c public.clinics;
  v_id uuid;
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  select * into c from public.clinics where id = p_clinic for update;
  if c.id is null then raise exception 'nao_encontrado'; end if;
  if p_covers_until is null or p_covers_until < p_paid_on then raise exception 'vencimento_invalido'; end if;

  insert into public.platform_payments (clinic_id, clinic_name, plan, amount_cents, method, paid_on,
                                        covers_until, notes, previous_status, previous_until, created_by)
  values (c.id, c.name, p_plan, p_amount_cents, p_method, p_paid_on,
          p_covers_until, nullif(trim(coalesce(p_notes, '')), ''), c.plan_status, c.paid_until, auth.uid())
  returning id into v_id;

  update public.clinics set plan_status = 'active', paid_until = p_covers_until where id = c.id;
  return v_id;
end;
$$;

-- Cancela um registro feito por engano. O pagamento continua visível, riscado.
-- Se for o último do consultório e nada mudou depois dele, a situação anterior volta.
create or replace function public.admin_void_payment(p_payment uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  p public.platform_payments;
  v_restored boolean := false;
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  select * into p from public.platform_payments where id = p_payment for update;
  if p.id is null or p.voided_at is not null then raise exception 'nao_encontrado'; end if;
  update public.platform_payments set voided_at = now() where id = p.id;

  if not exists (select 1 from public.platform_payments x
                 where x.clinic_id = p.clinic_id and x.voided_at is null and x.created_at > p.created_at) then
    update public.clinics
       set plan_status = p.previous_status, paid_until = p.previous_until
     where id = p.clinic_id and plan_status = 'active' and paid_until = p.covers_until;
    v_restored := found;
  else
    -- O pagamento seguinte passa a ter como "situação anterior" a de antes deste.
    update public.platform_payments
       set previous_status = p.previous_status, previous_until = p.previous_until
     where id = (select x.id from public.platform_payments x
                 where x.clinic_id = p.clinic_id and x.voided_at is null and x.created_at > p.created_at
                 order by x.created_at limit 1)
       and previous_until = p.covers_until;
  end if;
  return v_restored;
end;
$$;

-- As duas funções antigas continuam com o mesmo formato, agora com as anotações na tabela nova.
create or replace function public.admin_list_clinics()
returns table (
  id uuid, name text, created_at timestamptz, plan_status text, trial_ends_on date,
  paid_until date, billing_notes text, owner_name text, owner_email text,
  members bigint, patients bigint, appointments_30d bigint
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  return query
  select c.id, c.name, c.created_at, c.plan_status, c.trial_ends_on, c.paid_until,
         (select n.notes from public.platform_clinic_notes n where n.clinic_id = c.id),
         o.full_name, o.email,
         (select count(*) from public.clinic_members m where m.clinic_id = c.id),
         (select count(*) from public.patients p where p.clinic_id = c.id),
         (select count(*) from public.appointments a where a.clinic_id = c.id and a.created_at > now() - interval '30 days')
  from public.clinics c
  left join public.clinic_members o on o.clinic_id = c.id and o.role = 'owner'
  order by c.created_at desc;
end;
$$;

create or replace function public.admin_set_billing(
  p_clinic uuid, p_status text, p_trial_ends_on date, p_paid_until date, p_notes text
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  update public.clinics
     set plan_status = p_status, trial_ends_on = p_trial_ends_on, paid_until = p_paid_until
   where id = p_clinic;
  if not found then raise exception 'nao_encontrado'; end if;
  if nullif(trim(coalesce(p_notes, '')), '') is null then
    delete from public.platform_clinic_notes where clinic_id = p_clinic;
  else
    insert into public.platform_clinic_notes (clinic_id, notes) values (p_clinic, trim(p_notes))
    on conflict (clinic_id) do update set notes = excluded.notes, updated_at = now();
  end if;
end;
$$;

-- Permissões: só usuários logados chamam, e cada função confere se é administrador da plataforma.
revoke all on function public.admin_clinics(uuid) from public, anon;
revoke all on function public.admin_clinic_team(uuid) from public, anon;
revoke all on function public.admin_payments(uuid, date, date) from public, anon;
revoke all on function public.admin_register_payment(uuid, text, int, text, date, date, text) from public, anon;
revoke all on function public.admin_void_payment(uuid) from public, anon;
revoke all on function public.admin_list_clinics() from public, anon;
revoke all on function public.admin_set_billing(uuid, text, date, date, text) from public, anon;
grant execute on function public.admin_clinics(uuid) to authenticated;
grant execute on function public.admin_clinic_team(uuid) to authenticated;
grant execute on function public.admin_payments(uuid, date, date) to authenticated;
grant execute on function public.admin_register_payment(uuid, text, int, text, date, date, text) to authenticated;
grant execute on function public.admin_void_payment(uuid) to authenticated;
grant execute on function public.admin_list_clinics() to authenticated;
grant execute on function public.admin_set_billing(uuid, text, date, date, text) to authenticated;
