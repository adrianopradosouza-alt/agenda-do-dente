-- Agenda do Dente: imagens e exames do paciente (radiografias, fotos da boca, laudos em PDF).
--
-- São dados de saúde e seguem as regras do prontuário:
--  * Só dono(a), dentistas e quem tem o login ligado a um dentista VEEM.
--  * Só o próprio dentista (login ligado ao cadastro, com CRO) INCLUI, em seu nome.
--  * Nada é editado nem apagado: imagem errada é "retirada", com motivo, e continua guardada.
--  * Paciente com imagens não pode ser excluído antes de 20 anos (Lei 13.787/2018, art. 6º).
--
-- Os arquivos ficam num bucket privado: exames/<clinic_id>/<patient_id>/<uuid>.<ext>
-- A miniatura fica ao lado: <uuid>-mini.jpg
--
-- Pode ser rodado mais de uma vez sem problema.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exames', 'exames', false, 20971520, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.valid_teeth(p_teeth smallint[])
returns boolean
language sql immutable set search_path = ''
as $$
  select cardinality(p_teeth) <= 52
     and not exists (select 1 from unnest(p_teeth) t where t is null or t::text !~ '^([1-4][1-8]|[5-8][1-5])$');
$$;

create table if not exists public.clinical_images (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null,
  dentist_id uuid,
  dentist_name text not null,
  dentist_cro text not null,
  kind text not null check (kind in
    ('periapical', 'bitewing', 'panoramic', 'cephalometric', 'tomography', 'intraoral', 'extraoral', 'other')),
  taken_on date not null,
  teeth smallint[] not null default '{}' check (public.valid_teeth(teeth)),
  notes text check (char_length(notes) <= 2000),
  path text not null unique,
  thumb_path text,
  mime text not null,
  bytes bigint not null,
  voided_at timestamptz,
  void_reason text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (clinic_id, patient_id) references public.patients(clinic_id, id) on delete cascade,
  foreign key (clinic_id, dentist_id) references public.dentists(clinic_id, id) on delete set null (dentist_id)
);
create index if not exists clinical_images_patient_idx on public.clinical_images(patient_id, taken_on desc, created_at desc);

-- O arquivo precisa existir na pasta do próprio paciente. Tipo e tamanho vêm do arquivo, não do navegador.
create or replace function public.clinical_image_check()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_folder text := new.clinic_id || '/' || new.patient_id || '/';
  v_meta jsonb;
begin
  if new.taken_on > (now() at time zone (select timezone from public.clinics where id = new.clinic_id))::date then
    raise exception 'data_futura';
  end if;
  if not starts_with(new.path, v_folder) or (new.thumb_path is not null and not starts_with(new.thumb_path, v_folder)) then
    raise exception 'imagem_nao_enviada';
  end if;
  select metadata into v_meta from storage.objects where bucket_id = 'exames' and name = new.path;
  if not found or (new.thumb_path is not null and not exists (
    select 1 from storage.objects where bucket_id = 'exames' and name = new.thumb_path
  )) then
    raise exception 'imagem_nao_enviada';
  end if;
  new.mime := coalesce(v_meta ->> 'mimetype', 'application/octet-stream');
  new.bytes := coalesce((v_meta ->> 'size')::bigint, 0);
  new.voided_at := null;
  new.void_reason := null;
  return new;
end;
$$;

drop trigger if exists a_stamp on public.clinical_images;
create trigger a_stamp before insert on public.clinical_images
  for each row execute function public.clinical_stamp();
drop trigger if exists b_check on public.clinical_images;
create trigger b_check before insert on public.clinical_images
  for each row execute function public.clinical_image_check();
drop trigger if exists audit_images on public.clinical_images;
create trigger audit_images after insert or update or delete on public.clinical_images
  for each row execute function public.audit_row();

-- Retirar não apaga: a imagem sai da galeria, mas continua guardada com o motivo.
create or replace function public.void_clinical_image(p_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_image public.clinical_images;
begin
  select * into v_image from public.clinical_images where id = p_id for update;
  if not found or v_image.dentist_id is null
     or not public.can_write_clinical(v_image.clinic_id, v_image.dentist_id) then
    raise exception 'not_allowed';
  end if;
  if v_image.voided_at is not null then raise exception 'imagem_ja_retirada'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'campos_obrigatorios'; end if;
  update public.clinical_images
     set voided_at = now(), void_reason = left(trim(p_reason), 500)
   where id = p_id;
end;
$$;

alter table public.clinical_images enable row level security;
drop policy if exists images_select on public.clinical_images;
create policy images_select on public.clinical_images for select to authenticated
  using (public.can_view_clinical(clinic_id));
drop policy if exists images_insert on public.clinical_images;
create policy images_insert on public.clinical_images for insert to authenticated
  with check (public.can_write_clinical(clinic_id, dentist_id));
revoke all on public.clinical_images from anon, authenticated;
grant select, insert on public.clinical_images to authenticated;

-- ---------------------------------------------------------------------------
-- Arquivos: as mesmas regras, aplicadas ao bucket
-- ---------------------------------------------------------------------------
-- p_action: 'view' (abrir), 'add' (enviar) ou 'clean' (apagar só o que não pertence a nenhum registro:
-- envio que falhou no meio, ou arquivos de um consultório que já foi encerrado).
create or replace function public.can_use_exam_file(p_name text, p_action text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_clinic uuid;
  v_patient uuid;
begin
  if p_name !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}(-mini)?\.(jpg|png|webp|pdf)$' then
    return false;
  end if;
  v_clinic := split_part(p_name, '/', 1)::uuid;
  v_patient := split_part(p_name, '/', 2)::uuid;

  if p_action = 'view' then return public.can_view_clinical(v_clinic); end if;
  if p_action = 'add' then
    return exists (
      select 1 from public.dentists d
      where d.clinic_id = v_clinic and d.cro is not null and public.can_write_clinical(v_clinic, d.id)
    ) and exists (select 1 from public.patients p where p.id = v_patient and p.clinic_id = v_clinic);
  end if;
  if p_action = 'clean' then
    return not exists (select 1 from public.clinical_images i where i.path = p_name or i.thumb_path = p_name)
      and (public.can_view_clinical(v_clinic) or not exists (select 1 from public.clinics c where c.id = v_clinic));
  end if;
  return false;
end;
$$;

drop policy if exists exames_select on storage.objects;
create policy exames_select on storage.objects for select to authenticated
  using (bucket_id = 'exames' and (public.can_use_exam_file(name, 'view') or public.can_use_exam_file(name, 'clean')));
drop policy if exists exames_insert on storage.objects;
create policy exames_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'exames' and public.can_use_exam_file(name, 'add'));
drop policy if exists exames_delete on storage.objects;
create policy exames_delete on storage.objects for delete to authenticated
  using (bucket_id = 'exames' and public.can_use_exam_file(name, 'clean'));

-- Guarda legal: as imagens também contam.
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
     or exists (select 1 from public.treatment_plan_versions where patient_id = old.id and created_at > now() - interval '20 years')
     or exists (select 1 from public.clinical_images where patient_id = old.id and created_at > now() - interval '20 years')
  then
    raise exception 'prontuario_guarda_legal';
  end if;
  return old;
end;
$$;

revoke all on function public.void_clinical_image(uuid, text) from public, anon;
revoke all on function public.can_use_exam_file(text, text) from public, anon;
grant execute on function public.void_clinical_image(uuid, text) to authenticated;
grant execute on function public.can_use_exam_file(text, text) to authenticated;

notify pgrst, 'reload schema';
