-- Agenda do Dente: prontuário, receituário e atestados.
--
-- Regras principais:
--  * Só dono(a), dentistas e quem tem o login ligado a um dentista LEEM dados clínicos.
--    Recepção e administradores que não são dentistas não veem.
--  * Só o próprio dentista (login ligado ao cadastro, com CRO) ESCREVE, em seu nome.
--  * Registro clínico não é editado nem apagado: correção é um novo registro que aponta para o original.
--  * Paciente com prontuário não pode ser excluído antes de 20 anos do último registro (Lei 13.787/2018, art. 6º).

-- ---------------------------------------------------------------------------
-- Dados que os documentos exigem
-- ---------------------------------------------------------------------------
alter table public.patients
  add column cpf text check (cpf ~ '^[0-9]{11}$'),
  add column sex text check (sex in ('F', 'M')),
  add column address text,
  add column guardian_name text;

alter table public.dentists
  add column cro text check (cro ~ '^[0-9]{1,8}$'),
  add column cro_uf text check (cro_uf ~ '^[A-Z]{2}$'),
  add constraint dentists_cro_completo check ((cro is null) = (cro_uf is null));

-- ---------------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------------
create or replace function public.can_view_clinical(p_clinic uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.clinic_members m
    where m.clinic_id = p_clinic and m.user_id = (select auth.uid())
      and (
        m.role in ('owner', 'dentist')
        or exists (
          select 1 from public.dentists d
          where d.clinic_id = m.clinic_id and d.user_id = m.user_id and d.active
        )
      )
  );
$$;

create or replace function public.can_write_clinical(p_clinic uuid, p_dentist uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.dentists d
    join public.clinic_members m on m.clinic_id = d.clinic_id and m.user_id = d.user_id
    where d.id = p_dentist and d.clinic_id = p_clinic and d.active
      and d.user_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
-- Anamnese: cada atualização é uma nova versão; vale a mais recente.
create table public.clinical_anamneses (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null,
  dentist_id uuid,
  dentist_name text not null,
  dentist_cro text not null,
  chief_complaint text check (char_length(chief_complaint) <= 4000),
  allergies text check (char_length(allergies) <= 2000),
  medications text check (char_length(medications) <= 2000),
  conditions text[] not null default '{}',
  notes text check (char_length(notes) <= 8000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (clinic_id, patient_id) references public.patients(clinic_id, id) on delete cascade,
  foreign key (clinic_id, dentist_id) references public.dentists(clinic_id, id) on delete set null (dentist_id)
);
create index clinical_anamneses_patient_idx on public.clinical_anamneses(patient_id, created_at desc);

create table public.clinical_entries (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null,
  dentist_id uuid,
  dentist_name text not null,
  dentist_cro text not null,
  appointment_id uuid references public.appointments(id) on delete set null,
  kind text not null check (kind in ('evolution', 'exam', 'plan', 'complication')),
  entry_date date not null,
  tooth text check (char_length(tooth) <= 120),
  procedure text check (char_length(procedure) <= 300),
  description text not null check (char_length(description) between 1 and 8000),
  amends_id uuid references public.clinical_entries(id),
  amend_reason text check (char_length(amend_reason) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check ((amends_id is null) = (amend_reason is null)),
  foreign key (clinic_id, patient_id) references public.patients(clinic_id, id) on delete cascade,
  foreign key (clinic_id, dentist_id) references public.dentists(clinic_id, id) on delete set null (dentist_id)
);
create index clinical_entries_patient_idx on public.clinical_entries(patient_id, entry_date desc, created_at desc);
create index clinical_entries_amends_idx on public.clinical_entries(amends_id) where amends_id is not null;

-- Receitas e atestados. "snapshot" guarda os dados do paciente e do consultório como estavam na emissão.
create table public.clinical_documents (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null,
  dentist_id uuid,
  dentist_name text not null,
  dentist_cro text not null,
  kind text not null check (kind in ('prescription', 'antimicrobial', 'leave', 'attendance', 'companion')),
  content jsonb not null check (jsonb_typeof(content) = 'object' and pg_column_size(content) < 32768),
  snapshot jsonb not null,
  cancelled_at timestamptz,
  cancel_reason text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (clinic_id, patient_id) references public.patients(clinic_id, id) on delete cascade,
  foreign key (clinic_id, dentist_id) references public.dentists(clinic_id, id) on delete set null (dentist_id)
);
create index clinical_documents_patient_idx on public.clinical_documents(patient_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Autoria e consistência: preenchidas pelo banco, nunca pelo navegador
-- ---------------------------------------------------------------------------
create or replace function public.clinical_stamp()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare v_dentist public.dentists;
begin
  if new.dentist_id is null or not public.can_write_clinical(new.clinic_id, new.dentist_id) then
    raise exception 'not_allowed';
  end if;
  select * into v_dentist from public.dentists where id = new.dentist_id;
  if v_dentist.cro is null then raise exception 'cro_obrigatorio'; end if;
  new.dentist_name := v_dentist.full_name;
  new.dentist_cro := 'CRO-' || v_dentist.cro_uf || ' ' || v_dentist.cro;
  new.created_by := auth.uid();
  new.created_at := now();
  return new;
end;
$$;

create or replace function public.clinical_entry_check()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.entry_date > (now() at time zone (select timezone from public.clinics where id = new.clinic_id))::date then
    raise exception 'data_futura';
  end if;
  if new.appointment_id is not null and not exists (
    select 1 from public.appointments a
    where a.id = new.appointment_id and a.clinic_id = new.clinic_id and a.patient_id = new.patient_id
  ) then
    raise exception 'nao_encontrado';
  end if;
  if new.amends_id is not null and not exists (
    select 1 from public.clinical_entries e
    where e.id = new.amends_id and e.clinic_id = new.clinic_id and e.patient_id = new.patient_id
  ) then
    raise exception 'nao_encontrado';
  end if;
  return new;
end;
$$;

create or replace function public.clinical_document_check()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_patient public.patients;
  v_clinic public.clinics;
begin
  select * into v_patient from public.patients where id = new.patient_id and clinic_id = new.clinic_id;
  if not found then raise exception 'nao_encontrado'; end if;
  select * into v_clinic from public.clinics where id = new.clinic_id;

  if coalesce(trim(v_clinic.address), '') = '' then raise exception 'consultorio_incompleto'; end if;
  -- RDC Anvisa 471/2021, art. 6º: idade e sexo do paciente, endereço e telefone de quem emite.
  if new.kind = 'antimicrobial' then
    if coalesce(trim(v_clinic.phone), '') = '' then raise exception 'consultorio_incompleto'; end if;
    if v_patient.birth_date is null or v_patient.sex is null then raise exception 'paciente_incompleto'; end if;
  end if;
  if new.kind in ('prescription', 'antimicrobial') then
    if jsonb_typeof(new.content -> 'items') is distinct from 'array'
       or jsonb_array_length(new.content -> 'items') not between 1 and 15 then
      raise exception 'receita_vazia';
    end if;
  end if;
  -- O CID revela o diagnóstico: só com autorização do paciente.
  if coalesce(new.content ->> 'cid', '') <> '' and (new.content ->> 'cid_authorized') is distinct from 'true' then
    raise exception 'cid_sem_autorizacao';
  end if;

  new.cancelled_at := null;
  new.cancel_reason := null;
  new.snapshot := jsonb_build_object(
    'patient', jsonb_build_object(
      'full_name', v_patient.full_name, 'cpf', v_patient.cpf, 'birth_date', v_patient.birth_date,
      'sex', v_patient.sex, 'address', v_patient.address
    ),
    'clinic', jsonb_build_object('name', v_clinic.name, 'phone', v_clinic.phone, 'address', v_clinic.address)
  );
  return new;
end;
$$;

-- Os gatilhos rodam em ordem alfabética: a permissão ("a_") é conferida antes de tudo.
create trigger a_stamp before insert on public.clinical_anamneses
  for each row execute function public.clinical_stamp();
create trigger a_stamp before insert on public.clinical_entries
  for each row execute function public.clinical_stamp();
create trigger a_stamp before insert on public.clinical_documents
  for each row execute function public.clinical_stamp();
create trigger b_check before insert on public.clinical_entries
  for each row execute function public.clinical_entry_check();
create trigger b_check before insert on public.clinical_documents
  for each row execute function public.clinical_document_check();

create trigger audit_anamneses after insert or update or delete on public.clinical_anamneses
  for each row execute function public.audit_row();
create trigger audit_entries after insert or update or delete on public.clinical_entries
  for each row execute function public.audit_row();
create trigger audit_documents after insert or update or delete on public.clinical_documents
  for each row execute function public.audit_row();

-- Cancelar não apaga: o documento continua guardado, marcado como cancelado.
create or replace function public.cancel_clinical_document(p_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_doc public.clinical_documents;
begin
  select * into v_doc from public.clinical_documents where id = p_id for update;
  if not found or v_doc.dentist_id is null
     or not public.can_write_clinical(v_doc.clinic_id, v_doc.dentist_id) then
    raise exception 'not_allowed';
  end if;
  if v_doc.cancelled_at is not null then raise exception 'documento_ja_cancelado'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'campos_obrigatorios'; end if;
  update public.clinical_documents
     set cancelled_at = now(), cancel_reason = left(trim(p_reason), 500)
   where id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Guarda legal: 20 anos a partir do último registro
-- ---------------------------------------------------------------------------
create or replace function public.protect_medical_record()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Encerramento do consultório inteiro (delete_clinic) segue permitido ao dono.
  if not exists (select 1 from public.clinics where id = old.clinic_id) then return old; end if;
  if exists (select 1 from public.clinical_entries where patient_id = old.id and created_at > now() - interval '20 years')
     or exists (select 1 from public.clinical_anamneses where patient_id = old.id and created_at > now() - interval '20 years')
     or exists (select 1 from public.clinical_documents where patient_id = old.id and created_at > now() - interval '20 years')
  then
    raise exception 'prontuario_guarda_legal';
  end if;
  return old;
end;
$$;
create trigger patients_protect_record before delete on public.patients
  for each row execute function public.protect_medical_record();

-- ---------------------------------------------------------------------------
-- RLS: leitura restrita, inserção pelo próprio dentista, sem update nem delete
-- ---------------------------------------------------------------------------
alter table public.clinical_anamneses enable row level security;
alter table public.clinical_entries enable row level security;
alter table public.clinical_documents enable row level security;

create policy anamneses_select on public.clinical_anamneses for select to authenticated
  using (public.can_view_clinical(clinic_id));
create policy anamneses_insert on public.clinical_anamneses for insert to authenticated
  with check (public.can_write_clinical(clinic_id, dentist_id));
create policy entries_select on public.clinical_entries for select to authenticated
  using (public.can_view_clinical(clinic_id));
create policy entries_insert on public.clinical_entries for insert to authenticated
  with check (public.can_write_clinical(clinic_id, dentist_id));
create policy documents_select on public.clinical_documents for select to authenticated
  using (public.can_view_clinical(clinic_id));
create policy documents_insert on public.clinical_documents for insert to authenticated
  with check (public.can_write_clinical(clinic_id, dentist_id));

revoke all on public.clinical_anamneses, public.clinical_entries, public.clinical_documents from anon, authenticated;
grant select, insert on public.clinical_anamneses, public.clinical_entries, public.clinical_documents to authenticated;

revoke all on function public.can_view_clinical(uuid) from public, anon;
revoke all on function public.can_write_clinical(uuid, uuid) from public, anon;
revoke all on function public.cancel_clinical_document(uuid, text) from public, anon;
grant execute on function public.can_view_clinical(uuid) to authenticated;
grant execute on function public.can_write_clinical(uuid, uuid) to authenticated;
grant execute on function public.cancel_clinical_document(uuid, text) to authenticated;
