-- Agenda do Dente: personalização por consultório (logo, cor, textos).

alter table public.clinics
  add column logo_path text,
  add column brand_color text not null default '#0f766e' check (brand_color ~ '^#[0-9a-fA-F]{6}$'),
  add column address text,
  add column reminder_template text,
  add column procedures text[] not null default array[
    'Avaliação', 'Limpeza', 'Restauração', 'Canal', 'Extração', 'Clareamento', 'Manutenção de aparelho'
  ];

alter table public.clinics
  add constraint clinics_timezone_check check (timezone in (
    'America/Sao_Paulo', 'America/Bahia', 'America/Fortaleza', 'America/Recife', 'America/Belem',
    'America/Manaus', 'America/Cuiaba', 'America/Campo_Grande', 'America/Porto_Velho',
    'America/Boa_Vista', 'America/Rio_Branco', 'America/Noronha', 'America/Araguaina', 'America/Maceio'
  ));

-- Bucket público de logos. Cada consultório grava só na própria pasta: logos/<clinic_id>/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_manage_logo(p_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_folder text := split_part(p_name, '/', 1);
begin
  if v_folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.has_clinic_role(v_folder::uuid, array['owner','admin']::public.member_role[]);
end;
$$;
grant execute on function public.can_manage_logo(text) to authenticated;

create policy logos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and public.can_manage_logo(name));
create policy logos_update on storage.objects for update to authenticated
  using (bucket_id = 'logos' and public.can_manage_logo(name))
  with check (bucket_id = 'logos' and public.can_manage_logo(name));
create policy logos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'logos' and public.can_manage_logo(name));
create policy logos_select on storage.objects for select to authenticated
  using (bucket_id = 'logos' and public.can_manage_logo(name));
