-- Agenda do Dente: agendamento online pelo paciente, com aprovação do consultório.
-- O paciente escolhe um horário livre na página pública do consultório; o pedido
-- fica "pendente" (segurando o horário) até alguém da equipe aprovar ou recusar.
-- Só ao aprovar o paciente é cadastrado e a consulta entra na agenda.

-- ---------------------------------------------------------------------------
-- Configuração
-- ---------------------------------------------------------------------------
alter table public.clinics
  add column booking_enabled boolean not null default false,
  add column booking_slug text unique check (booking_slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  add column booking_min_notice_hours int not null default 2 check (booking_min_notice_hours in (0, 1, 2, 4, 12, 24, 48)),
  add column booking_max_days int not null default 30 check (booking_max_days between 1 and 90),
  add column booking_note text check (char_length(booking_note) <= 500);

grant update (booking_enabled, booking_slug, booking_min_notice_hours, booking_max_days, booking_note)
  on public.clinics to authenticated;

alter table public.dentists add column online_booking boolean not null default true;

-- ---------------------------------------------------------------------------
-- Pedidos de agendamento
-- ---------------------------------------------------------------------------
create table public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  dentist_id uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  full_name text not null check (char_length(full_name) between 2 and 160),
  phone text not null check (phone ~ '^[0-9]{10,13}$'),
  email text check (char_length(email) <= 200),
  notes text check (char_length(notes) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  appointment_id uuid references public.appointments(id) on delete set null,
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (clinic_id, dentist_id) references public.dentists(clinic_id, id) on delete cascade
);
create index booking_requests_clinic_idx on public.booking_requests(clinic_id, status, starts_at);
create index booking_requests_dentist_idx on public.booking_requests(dentist_id, starts_at) where status = 'pending';

alter table public.booking_requests enable row level security;
create policy booking_requests_select on public.booking_requests for select to authenticated
  using (public.is_clinic_member(clinic_id));
-- Inserção só pela função pública; decisão só pelas funções de aprovar/recusar.
revoke all on public.booking_requests from anon, authenticated;
grant select on public.booking_requests to authenticated;

create trigger audit_booking_requests after update or delete on public.booking_requests
for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Funções auxiliares
-- ---------------------------------------------------------------------------

-- Consultório com agendamento online ligado e acesso em dia.
create or replace function public.booking_clinic(p_slug text)
returns public.clinics
language sql stable security definer set search_path = ''
as $$
  select c.* from public.clinics c
  where c.booking_slug = lower(p_slug)
    and c.booking_enabled
    and c.plan_status <> 'blocked'
    and not (c.plan_status = 'trial' and c.trial_ends_on < (now() at time zone c.timezone)::date)
    and not (c.plan_status = 'active' and c.paid_until is not null
             and c.paid_until + 7 < (now() at time zone c.timezone)::date);
$$;
revoke execute on function public.booking_clinic(text) from public, anon, authenticated;

-- Horários livres de um dentista num dia (no fuso do consultório).
create or replace function public.booking_free_slots(p_clinic public.clinics, p_dentist uuid, p_day date)
returns setof timestamptz
language sql stable security definer set search_path = ''
as $$
  with d as (
    select id, slot_minutes from public.dentists
    where id = p_dentist and clinic_id = p_clinic.id and active and online_booking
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

-- Pedidos recusados ou vencidos são apagados depois de 90 dias (minimização de dados, LGPD).
create or replace function public.booking_cleanup()
returns void
language sql volatile security definer set search_path = ''
as $$
  delete from public.booking_requests
  where (status = 'rejected' or (status = 'pending' and starts_at < now()))
    and coalesce(decided_at, starts_at) < now() - interval '90 days';
$$;
revoke execute on function public.booking_cleanup() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Funções públicas (paciente, sem login)
-- ---------------------------------------------------------------------------

-- Dados da página de agendamento. Retorna null se o link não existir ou estiver desligado.
create or replace function public.booking_page(p_slug text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  c public.clinics;
begin
  c := public.booking_clinic(p_slug);
  if c.id is null then return null; end if;
  return jsonb_build_object(
    'name', c.name,
    'logo_path', c.logo_path,
    'brand_color', c.brand_color,
    'timezone', c.timezone,
    'address', c.address,
    'phone', c.phone,
    'note', c.booking_note,
    'max_days', c.booking_max_days,
    'today', (now() at time zone c.timezone)::date,
    'dentists', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'full_name', d.full_name, 'slot_minutes', d.slot_minutes,
        'weekdays', (select coalesce(jsonb_agg(distinct w.weekday), '[]'::jsonb)
                     from public.working_hours w where w.dentist_id = d.id))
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

create or replace function public.booking_slots(p_slug text, p_dentist uuid, p_day date)
returns setof timestamptz
language plpgsql stable security definer set search_path = ''
as $$
declare
  c public.clinics;
begin
  c := public.booking_clinic(p_slug);
  if c.id is null then return; end if;
  return query select * from public.booking_free_slots(c, p_dentist, p_day);
end;
$$;
revoke execute on function public.booking_slots(text, uuid, date) from public;
grant execute on function public.booking_slots(text, uuid, date) to anon, authenticated;

create or replace function public.booking_request(
  p_slug text, p_dentist uuid, p_starts timestamptz,
  p_name text, p_phone text, p_email text, p_notes text
)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c public.clinics;
  v_minutes int;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_id uuid;
begin
  c := public.booking_clinic(p_slug);
  if c.id is null then raise exception 'agendamento_indisponivel'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'campos_obrigatorios'; end if;
  if v_phone !~ '^[0-9]{10,13}$' then raise exception 'telefone_invalido'; end if;

  perform public.booking_cleanup();

  -- Um pedido por vez neste dentista, para dois pacientes não pegarem o mesmo horário.
  perform pg_advisory_xact_lock(hashtextextended(p_dentist::text, 0));

  if not exists (select 1 from public.booking_free_slots(c, p_dentist, (p_starts at time zone c.timezone)::date) s
                 where s = p_starts) then
    raise exception 'horario_indisponivel';
  end if;

  -- Limites contra abuso.
  if (select count(*) from public.booking_requests
      where clinic_id = c.id and phone = v_phone and status = 'pending' and starts_at > now()) >= 2 then
    raise exception 'pedidos_demais';
  end if;
  if (select count(*) from public.booking_requests
      where clinic_id = c.id and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'pedidos_demais';
  end if;

  select slot_minutes into v_minutes from public.dentists where id = p_dentist;
  insert into public.booking_requests (clinic_id, dentist_id, starts_at, ends_at, full_name, phone, email, notes)
  values (c.id, p_dentist, p_starts, p_starts + make_interval(mins => v_minutes),
          trim(p_name), v_phone, nullif(trim(coalesce(p_email, '')), ''), nullif(trim(coalesce(p_notes, '')), ''))
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.booking_request(text, uuid, timestamptz, text, text, text, text) from public;
grant execute on function public.booking_request(text, uuid, timestamptz, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Funções da equipe: aprovar e recusar
-- ---------------------------------------------------------------------------
create or replace function public.booking_approve(p_request uuid)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r public.booking_requests;
  v_patient uuid;
  v_appt uuid;
begin
  select * into r from public.booking_requests where id = p_request for update;
  if r.id is null or not public.is_clinic_member(r.clinic_id) then raise exception 'not_allowed'; end if;
  if r.status <> 'pending' then raise exception 'pedido_ja_decidido'; end if;

  -- Reaproveita o cadastro se o telefone já existir no consultório.
  select id into v_patient from public.patients
  where clinic_id = r.clinic_id and archived_at is null
    and regexp_replace(coalesce(phone, ''), '\D', '', 'g') = r.phone
  order by created_at limit 1;
  if v_patient is null then
    insert into public.patients (clinic_id, full_name, phone, email)
    values (r.clinic_id, r.full_name, r.phone, r.email)
    returning id into v_patient;
  end if;

  insert into public.appointments (clinic_id, dentist_id, patient_id, starts_at, ends_at, status, notes, created_by)
  values (r.clinic_id, r.dentist_id, v_patient, r.starts_at, r.ends_at, 'scheduled',
          concat_ws(E'\n', 'Agendado pelo paciente (online).', r.notes), auth.uid())
  returning id into v_appt;

  update public.booking_requests
  set status = 'approved', appointment_id = v_appt, decided_by = auth.uid(), decided_at = now()
  where id = r.id;
  return v_appt;
end;
$$;
revoke execute on function public.booking_approve(uuid) from public, anon;
grant execute on function public.booking_approve(uuid) to authenticated;

create or replace function public.booking_reject(p_request uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r public.booking_requests;
begin
  select * into r from public.booking_requests where id = p_request for update;
  if r.id is null or not public.is_clinic_member(r.clinic_id) then raise exception 'not_allowed'; end if;
  if r.status <> 'pending' then raise exception 'pedido_ja_decidido'; end if;
  update public.booking_requests
  set status = 'rejected', decided_by = auth.uid(), decided_at = now()
  where id = r.id;
end;
$$;
revoke execute on function public.booking_reject(uuid) from public, anon;
grant execute on function public.booking_reject(uuid) to authenticated;

