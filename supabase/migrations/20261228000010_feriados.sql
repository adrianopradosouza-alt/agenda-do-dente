-- Agenda do Dente: feriados nacionais e locais.
-- O feriado bloqueia a data na agenda de todos os dentistas e no agendamento online.
-- Cada dentista pode desbloquear uma data só para ele (dono e administrador, para qualquer um).
-- Consultas já marcadas não mudam.

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
create table public.holidays (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  day date not null,
  -- true: vale todo ano, no mesmo dia e mês (o ano de "day" é ignorado).
  yearly boolean not null default false,
  scope text not null default 'local' check (scope in ('national', 'local')),
  created_at timestamptz not null default now()
);
create unique index holidays_yearly_key on public.holidays
  (clinic_id, (extract(month from day)), (extract(day from day))) where yearly;
create unique index holidays_single_key on public.holidays (clinic_id, day) where not yearly;

create table public.holiday_unlocks (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  dentist_id uuid not null,
  day date not null,
  created_at timestamptz not null default now(),
  unique (dentist_id, day),
  foreign key (clinic_id, dentist_id) references public.dentists(clinic_id, id) on delete cascade
);
create index holiday_unlocks_clinic_idx on public.holiday_unlocks(clinic_id, day);

-- ---------------------------------------------------------------------------
-- Permissões: a equipe vê; dono e administrador editam os feriados;
-- o dentista desbloqueia só a própria agenda.
-- ---------------------------------------------------------------------------
alter table public.holidays enable row level security;
alter table public.holiday_unlocks enable row level security;

create policy holidays_select on public.holidays for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy holidays_write on public.holidays for all to authenticated
  using (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]))
  with check (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]));

create policy holiday_unlocks_select on public.holiday_unlocks for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy holiday_unlocks_write on public.holiday_unlocks for all to authenticated
  using (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]))
  with check (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]));
create policy holiday_unlocks_own on public.holiday_unlocks for all to authenticated
  using (
    public.is_clinic_member(clinic_id)
    and exists (
      select 1 from public.dentists d
      where d.id = holiday_unlocks.dentist_id
        and d.clinic_id = holiday_unlocks.clinic_id
        and d.user_id = (select auth.uid())
    )
  )
  with check (
    public.is_clinic_member(clinic_id)
    and exists (
      select 1 from public.dentists d
      where d.id = holiday_unlocks.dentist_id
        and d.clinic_id = holiday_unlocks.clinic_id
        and d.user_id = (select auth.uid())
    )
  );

revoke all on public.holidays, public.holiday_unlocks from anon, authenticated;
grant select, insert, update, delete on public.holidays to authenticated;
grant select, insert, delete on public.holiday_unlocks to authenticated;

-- ---------------------------------------------------------------------------
-- Feriados nacionais: entram prontos em cada consultório e depois são dele para editar.
-- ---------------------------------------------------------------------------

-- Domingo de Páscoa (algoritmo gregoriano anônimo).
create or replace function public.easter_sunday(p_year int)
returns date
language plpgsql immutable set search_path = ''
as $$
declare
  a int := p_year % 19;
  b int := p_year / 100;
  c int := p_year % 100;
  h int;
  l int;
  m int;
  n int;
begin
  h := (19 * a + b - b / 4 - (b - (b + 8) / 25 + 1) / 3 + 15) % 30;
  l := (32 + 2 * (b % 4) + 2 * (c / 4) - h - c % 4) % 7;
  m := (a + 11 * h + 22 * l) / 451;
  n := h + l - 7 * m + 114;
  return make_date(p_year, n / 31, n % 31 + 1);
end;
$$;

create or replace function public.seed_national_holidays(p_clinic uuid)
returns void
language sql volatile security definer set search_path = ''
as $$
  insert into public.holidays (clinic_id, name, day, yearly, scope)
  select p_clinic, f.name, make_date(extract(year from now())::int, f.m, f.d), true, 'national'
  from (values
    ('Confraternização Universal', 1, 1),
    ('Tiradentes', 4, 21),
    ('Dia do Trabalho', 5, 1),
    ('Independência do Brasil', 9, 7),
    ('Nossa Senhora Aparecida', 10, 12),
    ('Finados', 11, 2),
    ('Proclamação da República', 11, 15),
    ('Dia da Consciência Negra', 11, 20),
    ('Natal', 12, 25)
  ) as f(name, m, d)
  union all
  -- A data muda a cada ano: deste ano e dos próximos 25.
  select p_clinic, 'Sexta-feira Santa', public.easter_sunday(y) - 2, false, 'national'
  from generate_series(extract(year from now())::int, extract(year from now())::int + 25) y
  on conflict do nothing;
$$;
revoke execute on function public.easter_sunday(int) from public, anon, authenticated;
revoke execute on function public.seed_national_holidays(uuid) from public, anon, authenticated;

create or replace function public.clinics_seed_holidays()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.seed_national_holidays(new.id);
  return new;
end;
$$;
revoke execute on function public.clinics_seed_holidays() from public, anon, authenticated;
create trigger clinics_seed_holidays after insert on public.clinics
  for each row execute function public.clinics_seed_holidays();

-- Consultórios que já existem.
select public.seed_national_holidays(id) from public.clinics;

-- Registro de atividades. A carga automática dos nacionais (feita por trigger) não é registrada.
create trigger audit_holidays after insert or update or delete on public.holidays
  for each row when (pg_trigger_depth() = 0) execute function public.audit_row();
create trigger audit_holiday_unlocks after insert or delete on public.holiday_unlocks
  for each row when (pg_trigger_depth() = 0) execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Bloqueio
-- ---------------------------------------------------------------------------

-- A data está bloqueada para este dentista?
create or replace function public.holiday_blocked(p_clinic uuid, p_dentist uuid, p_day date)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.holidays h
    where h.clinic_id = p_clinic
      and (h.day = p_day
           or (h.yearly and extract(month from h.day) = extract(month from p_day)
               and extract(day from h.day) = extract(day from p_day)))
  ) and not exists (
    select 1 from public.holiday_unlocks u
    where u.dentist_id = p_dentist and u.clinic_id = p_clinic and u.day = p_day
  );
$$;
revoke execute on function public.holiday_blocked(uuid, uuid, date) from public, anon, authenticated;

-- Impede marcar, remarcar ou reabrir consulta em feriado bloqueado, por qualquer caminho.
-- Datas passadas ficam livres, para registrar um atendimento que já aconteceu.
create or replace function public.guard_holiday()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_tz text;
  v_day date;
begin
  if new.status = 'cancelled' then return new; end if;
  if tg_op = 'UPDATE' and new.starts_at = old.starts_at and new.dentist_id = old.dentist_id
     and old.status <> 'cancelled' then
    return new;
  end if;
  select timezone into v_tz from public.clinics where id = new.clinic_id;
  v_day := (new.starts_at at time zone v_tz)::date;
  if v_day >= (now() at time zone v_tz)::date
     and public.holiday_blocked(new.clinic_id, new.dentist_id, v_day) then
    raise exception 'feriado_bloqueado';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_holiday() from public, anon, authenticated;
create trigger appointments_guard_holiday before insert or update on public.appointments
  for each row execute function public.guard_holiday();

-- Agendamento online: igual à versão anterior, com o bloqueio de feriado.
create or replace function public.booking_free_slots(p_clinic public.clinics, p_dentist uuid, p_day date)
returns setof timestamptz
language sql stable security definer set search_path = ''
as $$
  with d as (
    select id, slot_minutes from public.dentists
    where id = p_dentist and clinic_id = p_clinic.id and active and online_booking
      and not public.holiday_blocked(p_clinic.id, p_dentist, p_day)
  ),
  limits as (
    select now() + make_interval(hours => p_clinic.booking_min_notice_hours) as earliest,
           (now() at time zone p_clinic.timezone)::date + p_clinic.booking_max_days as last_day
  ),
  slots as (
    select gs as starts_at, gs + make_interval(mins => d.slot_minutes) as ends_at
    from d
    join public.working_hours w on w.dentist_id = d.id and w.weekday = extract(dow from p_day)
    cross join lateral generate_series(
      (p_day + w.start_time) at time zone p_clinic.timezone,
      (p_day + w.end_time) at time zone p_clinic.timezone - make_interval(mins => d.slot_minutes),
      make_interval(mins => d.slot_minutes)
    ) gs
  )
  select s.starts_at from slots s, limits l
  where p_day <= l.last_day
    and s.starts_at >= l.earliest
    and not exists (
      select 1 from public.appointments a
      where a.dentist_id = p_dentist and a.status in ('scheduled', 'confirmed', 'done')
        and tstzrange(a.starts_at, a.ends_at) && tstzrange(s.starts_at, s.ends_at))
    and not exists (
      select 1 from public.booking_requests r
      where r.dentist_id = p_dentist and r.status = 'pending'
        and tstzrange(r.starts_at, r.ends_at) && tstzrange(s.starts_at, s.ends_at))
  order by 1;
$$;
revoke execute on function public.booking_free_slots(public.clinics, uuid, date) from public, anon, authenticated;

-- Página pública: informa os dias bloqueados de cada dentista, para nem aparecerem na escolha.
create or replace function public.booking_page(p_slug text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  c public.clinics;
  v_today date;
begin
  c := public.booking_clinic(p_slug);
  if c.id is null then return null; end if;
  v_today := (now() at time zone c.timezone)::date;
  return jsonb_build_object(
    'name', c.name,
    'logo_path', c.logo_path,
    'brand_color', c.brand_color,
    'timezone', c.timezone,
    'address', c.address,
    'phone', c.phone,
    'note', c.booking_note,
    'max_days', c.booking_max_days,
    'today', v_today,
    'dentists', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'full_name', d.full_name, 'slot_minutes', d.slot_minutes,
        'weekdays', (select coalesce(jsonb_agg(distinct w.weekday), '[]'::jsonb)
                     from public.working_hours w where w.dentist_id = d.id),
        'blocked_days', (select coalesce(jsonb_agg(v_today + i order by i), '[]'::jsonb)
                         from generate_series(0, c.booking_max_days) i
                         where public.holiday_blocked(c.id, d.id, v_today + i)))
        order by d.full_name)
      from public.dentists d
      where d.clinic_id = c.id and d.active and d.online_booking
        and exists (select 1 from public.working_hours w where w.dentist_id = d.id)
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.booking_page(text) from public;
grant execute on function public.booking_page(text) to anon, authenticated;
