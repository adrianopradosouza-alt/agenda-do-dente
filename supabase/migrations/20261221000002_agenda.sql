-- Agenda do Dente: pacientes, dentistas, horários de atendimento e consultas.

create extension if not exists btree_gist with schema extensions;

alter table public.clinics add column timezone text not null default 'America/Sao_Paulo';

-- ---------------------------------------------------------------------------
-- Pacientes
-- ---------------------------------------------------------------------------
create table public.patients (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 160),
  phone text,
  email text,
  birth_date date,
  notes text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (clinic_id, id)
);
create index patients_clinic_name_idx on public.patients(clinic_id, lower(full_name));

-- ---------------------------------------------------------------------------
-- Dentistas (podem ou não ter login no sistema)
-- ---------------------------------------------------------------------------
create table public.dentists (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 160),
  user_id uuid references auth.users(id) on delete set null,
  color text not null default '#0f766e' check (color ~ '^#[0-9a-fA-F]{6}$'),
  slot_minutes int not null default 30 check (slot_minutes in (10, 15, 20, 30, 45, 60)),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (clinic_id, id)
);
create index dentists_clinic_idx on public.dentists(clinic_id);

-- Horário de atendimento semanal (0 = domingo ... 6 = sábado). Vários turnos por dia.
create table public.working_hours (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  dentist_id uuid not null,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null check (end_time > start_time),
  foreign key (clinic_id, dentist_id) references public.dentists(clinic_id, id) on delete cascade
);
create index working_hours_dentist_idx on public.working_hours(dentist_id, weekday);

-- ---------------------------------------------------------------------------
-- Consultas
-- ---------------------------------------------------------------------------
create type public.appointment_status as enum ('scheduled', 'confirmed', 'done', 'no_show', 'cancelled');

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  dentist_id uuid not null,
  patient_id uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'scheduled',
  procedure text,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at - starts_at <= interval '12 hours'),
  foreign key (clinic_id, dentist_id) references public.dentists(clinic_id, id) on delete cascade,
  foreign key (clinic_id, patient_id) references public.patients(clinic_id, id) on delete cascade,
  -- Um dentista não pode ter duas consultas ativas no mesmo horário.
  constraint appointments_no_overlap exclude using gist (
    dentist_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status in ('scheduled', 'confirmed', 'done'))
);
create index appointments_clinic_time_idx on public.appointments(clinic_id, starts_at);
create index appointments_patient_idx on public.appointments(patient_id, starts_at desc);

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;
create trigger appointments_touch before update on public.appointments
for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: toda a equipe usa a agenda e os pacientes; dono/admin configuram dentistas.
-- ---------------------------------------------------------------------------
alter table public.patients enable row level security;
alter table public.dentists enable row level security;
alter table public.working_hours enable row level security;
alter table public.appointments enable row level security;

create policy patients_select on public.patients for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy patients_insert on public.patients for insert to authenticated
  with check (public.is_clinic_member(clinic_id));
create policy patients_update on public.patients for update to authenticated
  using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));
create policy patients_delete on public.patients for delete to authenticated
  using (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]));

create policy dentists_select on public.dentists for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy dentists_write on public.dentists for all to authenticated
  using (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]))
  with check (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]));

create policy working_hours_select on public.working_hours for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy working_hours_write on public.working_hours for all to authenticated
  using (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]))
  with check (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]));

create policy appointments_select on public.appointments for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy appointments_insert on public.appointments for insert to authenticated
  with check (public.is_clinic_member(clinic_id) and created_by = (select auth.uid()));
create policy appointments_update on public.appointments for update to authenticated
  using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));
create policy appointments_delete on public.appointments for delete to authenticated
  using (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]));

revoke all on public.patients, public.dentists, public.working_hours, public.appointments from anon;
grant select, insert, update, delete on public.patients, public.dentists, public.working_hours, public.appointments to authenticated;
