-- Agenda do Dente: limites das imagens e exames.
--  * Cada arquivo: até 5 MB. Vale só para envios novos; o que já está guardado não muda.
--  * Total por consultório: 2 GB, somando imagens, miniaturas e imagens retiradas (que continuam guardadas).
--
-- Para mudar o total, altere o número em exam_storage_limit() e rode só essa função.
--
-- Depende de 20261230000017_imagens.sql. Pode ser rodado mais de uma vez sem problema.

update storage.buckets set file_size_limit = 5242880 where id = 'exames';

create or replace function public.exam_storage_limit()
returns bigint
language sql immutable set search_path = ''
as $$ select 2147483648::bigint $$;

-- Espaço ocupado pela pasta do consultório. Uso interno: quem consulta é exam_storage_usage(), que confere a permissão.
-- A faixa de nomes (de "id/" até "id0", o caractere seguinte à barra) usa o índice do Storage.
create or replace function public.exam_storage_used(p_clinic text)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint
  from storage.objects o
  where o.bucket_id = 'exames'
    and o.name collate "C" >= p_clinic || '/'
    and o.name collate "C" < p_clinic || '0';
$$;

create or replace function public.exam_storage_usage(p_clinic uuid)
returns table (used bigint, max bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.can_view_clinical(p_clinic) then raise exception 'not_allowed'; end if;
  return query select public.exam_storage_used(p_clinic::text), public.exam_storage_limit();
end;
$$;

-- Com o espaço cheio, nem o arquivo entra.
create or replace function public.exam_storage_open(p_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$ select public.exam_storage_used(split_part(p_name, '/', 1)) < public.exam_storage_limit() $$;

drop policy if exists exames_insert on storage.objects;
create policy exames_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'exames' and public.can_use_exam_file(name, 'add') and public.exam_storage_open(name));

-- Ao registrar na ficha, os arquivos já foram enviados e entram na soma: o envio que passa do total é recusado inteiro.
create or replace function public.clinical_image_space()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if public.exam_storage_used(new.clinic_id::text) > public.exam_storage_limit() then
    raise exception 'espaco_cheio';
  end if;
  return new;
end;
$$;

drop trigger if exists c_space on public.clinical_images;
create trigger c_space before insert on public.clinical_images
  for each row execute function public.clinical_image_space();

revoke all on function public.exam_storage_used(text) from public, anon, authenticated;
revoke all on function public.exam_storage_usage(uuid) from public, anon;
revoke all on function public.exam_storage_open(text) from public, anon;
grant execute on function public.exam_storage_usage(uuid) to authenticated;
grant execute on function public.exam_storage_open(text) to authenticated;

notify pgrst, 'reload schema';
