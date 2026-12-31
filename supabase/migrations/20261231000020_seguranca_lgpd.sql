-- Agenda do Dente: ajustes de segurança e LGPD achados na revisão geral.
--
-- 1. Exames de consultório encerrado: se sobrasse algum arquivo, qualquer usuário do sistema conseguia abrir
--    ou apagar. Agora só quem encerrou a conta consegue, e apenas para terminar a limpeza.
-- 2. Aceite dos termos de uso, da política de privacidade e do contrato de dados: fica registrado quem aceitou,
--    qual versão e quando.
-- 3. Um administrador que não é dentista conseguia dar a si mesmo acesso ao prontuário, mudando o próprio papel
--    ou ligando o próprio login a um dentista. Agora isso depende do dono(a).
-- 4. Registro de acesso (data, hora e IP de cada entrada) por 6 meses, como pede o Marco Civil da Internet (art. 15).
--
-- Depende de 20261231000019_limite_imagens.sql. Pode ser rodado mais de uma vez sem problema.

-- ---------------------------------------------------------------------------
-- 1. Encerramento de conta
-- ---------------------------------------------------------------------------
-- Guarda só códigos, sem nome nem dado do consultório. Ninguém lê direto: uso interno das funções abaixo.
create table if not exists public.clinic_closures (
  clinic_id uuid primary key,
  closed_by uuid references auth.users(id) on delete set null,
  closed_at timestamptz not null default now()
);
alter table public.clinic_closures enable row level security;
revoke all on public.clinic_closures from anon, authenticated;

create or replace function public.delete_clinic(p_clinic uuid, p_confirm_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_name text;
begin
  if not public.has_clinic_role(p_clinic, array['owner']::public.member_role[]) then
    raise exception 'not_allowed';
  end if;
  select name into v_name from public.clinics where id = p_clinic;
  if v_name is null or trim(lower(v_name)) <> trim(lower(p_confirm_name)) then
    raise exception 'confirmacao_invalida';
  end if;
  insert into public.clinic_closures (clinic_id, closed_by) values (p_clinic, auth.uid());
  delete from public.clinics where id = p_clinic;
end;
$$;
revoke all on function public.delete_clinic(uuid, text) from public, anon;
grant execute on function public.delete_clinic(uuid, text) to authenticated;

-- 'clean' muda: "consultório não existe mais" deixou de bastar.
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
      and (
        public.can_view_clinical(v_clinic)
        or exists (select 1 from public.clinic_closures c where c.clinic_id = v_clinic and c.closed_by = auth.uid())
      );
  end if;
  return false;
end;
$$;

-- O que ainda falta apagar dos consultórios que esta pessoa encerrou, inclusive envios que nunca entraram na ficha.
create or replace function public.closed_exam_files()
returns setof text
language sql stable security definer set search_path = ''
as $$
  select o.name
  from public.clinic_closures c
  join storage.objects o on o.bucket_id = 'exames'
    and o.name collate "C" >= c.clinic_id::text || '/'
    and o.name collate "C" < c.clinic_id::text || '0'
  where c.closed_by = (select auth.uid())
  order by o.name
  limit 500;
$$;
revoke all on function public.closed_exam_files() from public, anon;
grant execute on function public.closed_exam_files() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Registro de aceites
-- ---------------------------------------------------------------------------
create table if not exists public.legal_acceptances (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  user_email text,
  -- Sem referência: a prova do contrato continua depois que a conta é encerrada.
  clinic_id uuid,
  document text not null check (document in ('termos', 'privacidade', 'contrato')),
  version text not null check (version ~ '^\d{4}-\d{2}-\d{2}$'),
  accepted_at timestamptz not null default now(),
  unique (user_id, clinic_id, document, version)
);
alter table public.legal_acceptances enable row level security;
drop policy if exists legal_select_own on public.legal_acceptances;
create policy legal_select_own on public.legal_acceptances for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.legal_acceptances from anon, authenticated;
grant select on public.legal_acceptances to authenticated;

-- Todos aceitam os termos e a política. O contrato de dados é aceito só pelo dono(a), pelo consultório.
create or replace function public.accept_legal(p_clinic uuid, p_version text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_clinic_member(p_clinic) then raise exception 'not_allowed'; end if;
  insert into public.legal_acceptances (user_id, user_email, clinic_id, document, version)
  select auth.uid(), nullif(auth.jwt() ->> 'email', ''), p_clinic, d, p_version
  from unnest(array['termos', 'privacidade', 'contrato']) d
  where d <> 'contrato' or public.has_clinic_role(p_clinic, array['owner']::public.member_role[])
  on conflict do nothing;
end;
$$;
revoke all on function public.accept_legal(uuid, text) from public, anon;
grant execute on function public.accept_legal(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Ninguém amplia o próprio acesso
-- ---------------------------------------------------------------------------
create or replace function public.guard_self_role()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.role <> old.role and (
    old.user_id = auth.uid()
    or not public.has_clinic_role(old.clinic_id, array['owner','admin']::public.member_role[])
  ) then
    raise exception 'not_allowed';
  end if;
  return new;
end;
$$;

create or replace function public.guard_self_dentist_link()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.user_id = auth.uid()
     and (tg_op = 'INSERT' or new.user_id is distinct from old.user_id or (new.active and not old.active))
     -- Quem já vê o prontuário (dono ou dentista) não ganha nada com a ligação.
     and not public.can_view_clinical(new.clinic_id) then
    raise exception 'ligar_proprio_login';
  end if;
  return new;
end;
$$;
drop trigger if exists dentists_guard_self_link on public.dentists;
create trigger dentists_guard_self_link before insert or update on public.dentists
  for each row execute function public.guard_self_dentist_link();

-- ---------------------------------------------------------------------------
-- 4. Registro de acesso
-- ---------------------------------------------------------------------------
create table if not exists public.access_log (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  user_email text,
  ip inet,
  created_at timestamptz not null default now()
);
create index if not exists access_log_created_idx on public.access_log(created_at);
alter table public.access_log enable row level security;
revoke all on public.access_log from anon, authenticated;

create or replace function public.log_access(p_ip text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_ip inet;
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  if pg_input_is_valid(p_ip, 'inet') then v_ip := p_ip::inet; end if;
  delete from public.access_log where created_at < now() - interval '6 months';
  insert into public.access_log (user_id, user_email, ip)
  values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), v_ip);
end;
$$;
revoke all on function public.log_access(text) from public, anon;
grant execute on function public.log_access(text) to authenticated;

notify pgrst, 'reload schema';
