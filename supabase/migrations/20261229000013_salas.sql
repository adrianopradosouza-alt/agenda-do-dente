-- Agenda do Dente: salas do consultório.
-- Dono e administrador criam as salas em Configurações; ao marcar a consulta, a equipe pode escolher uma.
-- O banco impede duas consultas ativas na mesma sala ao mesmo tempo, mesmo com dentistas diferentes.
-- Sala é opcional: consultório sem salas cadastradas continua funcionando como antes.

-- ---------------------------------------------------------------------------
-- Tabela
-- ---------------------------------------------------------------------------
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  -- false: não aparece mais ao agendar, mas continua nas consultas que já a usam.
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (clinic_id, id)
);
create unique index rooms_name_key on public.rooms (clinic_id, lower(trim(name)));

alter table public.rooms enable row level security;
create policy rooms_select on public.rooms for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy rooms_write on public.rooms for all to authenticated
  using (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]))
  with check (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]));

revoke all on public.rooms from anon, authenticated;
grant select, insert, update, delete on public.rooms to authenticated;

create trigger audit_rooms after insert or update or delete on public.rooms
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Sala da consulta
-- ---------------------------------------------------------------------------
alter table public.appointments
  add column room_id uuid,
  -- A sala precisa ser do mesmo consultório.
  add constraint appointments_room_fkey foreign key (clinic_id, room_id)
    references public.rooms(clinic_id, id) on delete set null (room_id),
  -- Uma sala não pode ter duas consultas ativas no mesmo horário.
  add constraint appointments_room_no_overlap exclude using gist (
    room_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (room_id is not null and status in ('scheduled', 'confirmed', 'done'));

-- Sala com consultas não é excluída, para não apagar o histórico: basta desativar.
create or replace function public.guard_room_delete()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Ao encerrar a conta, o consultório já não existe e tudo pode ser apagado.
  if exists (select 1 from public.clinics where id = old.clinic_id)
     and exists (select 1 from public.appointments where clinic_id = old.clinic_id and room_id = old.id) then
    raise exception 'sala_em_uso';
  end if;
  return old;
end;
$$;
revoke execute on function public.guard_room_delete() from public, anon, authenticated;
create trigger rooms_guard_delete before delete on public.rooms
  for each row execute function public.guard_room_delete();

-- ---------------------------------------------------------------------------
-- Agendamento online: a equipe pode escolher a sala ao aprovar.
-- Igual à versão anterior, com p_room. A versão antiga sai para não haver duas com o mesmo nome;
-- chamar só com p_request continua valendo.
-- ---------------------------------------------------------------------------
drop function public.booking_approve(uuid);
create function public.booking_approve(p_request uuid, p_room uuid default null)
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

  insert into public.appointments (clinic_id, dentist_id, room_id, patient_id, starts_at, ends_at, status, notes, created_by)
  values (r.clinic_id, r.dentist_id, p_room, v_patient, r.starts_at, r.ends_at, 'scheduled',
          concat_ws(E'\n', 'Agendado pelo paciente (online).', r.notes), auth.uid())
  returning id into v_appt;

  update public.booking_requests
  set status = 'approved', appointment_id = v_appt, decided_by = auth.uid(), decided_at = now()
  where id = r.id;
  return v_appt;
end;
$$;
revoke execute on function public.booking_approve(uuid, uuid) from public, anon;
grant execute on function public.booking_approve(uuid, uuid) to authenticated;

-- Avisa a API do Supabase que há tabela, coluna e função novas.
notify pgrst, 'reload schema';
