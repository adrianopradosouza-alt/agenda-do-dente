-- Agenda do Dente: controle de cobrança por consultório e painel do dono do sistema.

alter table public.clinics
  add column plan_status text not null default 'trial' check (plan_status in ('trial', 'active', 'blocked')),
  add column trial_ends_on date not null default (current_date + 14),
  add column paid_until date,
  add column billing_notes text;

-- Dono/admin do consultório só altera os campos de configuração, nunca os de cobrança.
revoke update on public.clinics from authenticated;
grant update (name, phone, address, brand_color, timezone, reminder_template, procedures, logo_path)
  on public.clinics to authenticated;

-- Quem administra a plataforma (você).
create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;

create or replace function public.is_platform_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.platform_admins where user_id = (select auth.uid()));
$$;
grant execute on function public.is_platform_admin() to authenticated;

-- Lista todos os consultórios (só para administradores da plataforma).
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
  select c.id, c.name, c.created_at, c.plan_status, c.trial_ends_on, c.paid_until, c.billing_notes,
         o.full_name, o.email,
         (select count(*) from public.clinic_members m where m.clinic_id = c.id),
         (select count(*) from public.patients p where p.clinic_id = c.id),
         (select count(*) from public.appointments a where a.clinic_id = c.id and a.created_at > now() - interval '30 days')
  from public.clinics c
  left join public.clinic_members o on o.clinic_id = c.id and o.role = 'owner'
  order by c.created_at desc;
end;
$$;
grant execute on function public.admin_list_clinics() to authenticated;

create or replace function public.admin_set_billing(
  p_clinic uuid, p_status text, p_trial_ends_on date, p_paid_until date, p_notes text
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  update public.clinics
     set plan_status = p_status, trial_ends_on = p_trial_ends_on, paid_until = p_paid_until, billing_notes = p_notes
   where id = p_clinic;
end;
$$;
grant execute on function public.admin_set_billing(uuid, text, date, date, text) to authenticated;
revoke execute on function public.admin_list_clinics() from anon;
revoke execute on function public.admin_set_billing(uuid, text, date, date, text) from anon;
