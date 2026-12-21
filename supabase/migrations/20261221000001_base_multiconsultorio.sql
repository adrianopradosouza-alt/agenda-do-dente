-- Agenda do Dente: base multi-consultório
-- Cada consultório (clinic) tem seus membros; todo dado é isolado por clinic_id via RLS.

create extension if not exists pgcrypto;

create type public.member_role as enum ('owner', 'admin', 'dentist', 'reception');

create table public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  phone text,
  created_at timestamptz not null default now()
);

create table public.clinic_members (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null,
  full_name text not null check (char_length(full_name) between 1 and 120),
  email text not null,
  created_at timestamptz not null default now(),
  primary key (clinic_id, user_id)
);
create index clinic_members_user_idx on public.clinic_members(user_id);

create table public.clinic_invites (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  email text not null,
  role public.member_role not null check (role <> 'owner'),
  token uuid not null unique default gen_random_uuid(),
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null
);
create index clinic_invites_clinic_idx on public.clinic_invites(clinic_id);

-- ---------------------------------------------------------------------------
-- Funções auxiliares (security definer evita recursão nas policies)
-- ---------------------------------------------------------------------------

create or replace function public.is_clinic_member(p_clinic uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.clinic_members m
    where m.clinic_id = p_clinic and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_clinic_role(p_clinic uuid, p_roles public.member_role[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.clinic_members m
    where m.clinic_id = p_clinic and m.user_id = (select auth.uid())
      and m.role = any (p_roles)
  );
$$;

-- Cria um consultório e torna o usuário atual seu dono.
create or replace function public.create_clinic(p_name text, p_full_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := coalesce(auth.jwt() ->> 'email', '');
  v_clinic uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  insert into public.clinics (name) values (trim(p_name)) returning id into v_clinic;
  insert into public.clinic_members (clinic_id, user_id, role, full_name, email)
  values (v_clinic, v_uid, 'owner', trim(p_full_name), lower(v_email));
  return v_clinic;
end;
$$;

-- Dados públicos mínimos de um convite, para a tela de aceite.
create or replace function public.get_invite(p_token uuid)
returns table (clinic_name text, email text, role public.member_role, expired boolean, accepted boolean)
language sql stable security definer set search_path = ''
as $$
  select c.name, i.email, i.role, i.expires_at < now(), i.accepted_at is not null
  from public.clinic_invites i join public.clinics c on c.id = i.clinic_id
  where i.token = p_token;
$$;

-- Aceita um convite: o e-mail do usuário logado precisa ser o do convite.
create or replace function public.accept_invite(p_token uuid, p_full_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_inv public.clinic_invites;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  select * into v_inv from public.clinic_invites where token = p_token for update;
  if not found then raise exception 'invite_not_found'; end if;
  if v_inv.accepted_at is not null then raise exception 'invite_already_used'; end if;
  if v_inv.expires_at < now() then raise exception 'invite_expired'; end if;
  if lower(v_inv.email) <> v_email then raise exception 'invite_email_mismatch'; end if;

  insert into public.clinic_members (clinic_id, user_id, role, full_name, email)
  values (v_inv.clinic_id, v_uid, v_inv.role, trim(p_full_name), v_email)
  on conflict (clinic_id, user_id) do nothing;

  update public.clinic_invites
     set accepted_at = now(), accepted_by = v_uid
   where id = v_inv.id;
  return v_inv.clinic_id;
end;
$$;

-- Impede que o consultório fique sem dono e que alguém vire dono por update.
create or replace function public.protect_owner()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.clinic_id <> old.clinic_id or new.user_id <> old.user_id then
      raise exception 'cannot_move_member';
    end if;
    if (old.role = 'owner') <> (new.role = 'owner') then
      raise exception 'cannot_change_owner_role';
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    if old.role = 'owner' and exists (select 1 from public.clinics where id = old.clinic_id) then
      raise exception 'cannot_remove_owner';
    end if;
    return old;
  end if;
  return null;
end;
$$;

create trigger clinic_members_protect_owner
before update or delete on public.clinic_members
for each row execute function public.protect_owner();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.clinics enable row level security;
alter table public.clinic_members enable row level security;
alter table public.clinic_invites enable row level security;

-- clinics: membros leem; dono/admin editam. Criação só via create_clinic().
create policy clinics_select on public.clinics for select to authenticated
  using (public.is_clinic_member(id));
create policy clinics_update on public.clinics for update to authenticated
  using (public.has_clinic_role(id, array['owner','admin']::public.member_role[]))
  with check (public.has_clinic_role(id, array['owner','admin']::public.member_role[]));

-- clinic_members: membros veem a equipe; dono/admin alteram papéis e removem.
-- Inserção só via create_clinic() / accept_invite().
create policy members_select on public.clinic_members for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy members_update on public.clinic_members for update to authenticated
  using (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]))
  with check (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]));
create policy members_update_self on public.clinic_members for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy members_delete on public.clinic_members for delete to authenticated
  using (
    public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[])
    or user_id = (select auth.uid())
  );

-- Membro comum só pode mudar o próprio nome, não o próprio papel.
create or replace function public.guard_self_role()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.role <> old.role
     and not public.has_clinic_role(old.clinic_id, array['owner','admin']::public.member_role[]) then
    raise exception 'not_allowed';
  end if;
  return new;
end;
$$;
create trigger clinic_members_guard_self_role
before update on public.clinic_members
for each row execute function public.guard_self_role();

-- clinic_invites: só dono/admin.
create policy invites_select on public.clinic_invites for select to authenticated
  using (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]));
create policy invites_insert on public.clinic_invites for insert to authenticated
  with check (
    public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[])
    and invited_by = (select auth.uid())
  );
create policy invites_delete on public.clinic_invites for delete to authenticated
  using (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]));

-- Permissões
revoke all on function public.create_clinic(text, text) from public, anon;
revoke all on function public.accept_invite(uuid, text) from public, anon;
grant execute on function public.create_clinic(text, text) to authenticated;
grant execute on function public.accept_invite(uuid, text) to authenticated;
grant execute on function public.get_invite(uuid) to anon, authenticated;
grant execute on function public.is_clinic_member(uuid) to authenticated;
grant execute on function public.has_clinic_role(uuid, public.member_role[]) to authenticated;

revoke all on public.clinics, public.clinic_members, public.clinic_invites from anon;
grant select, update on public.clinics to authenticated;
grant select, update, delete on public.clinic_members to authenticated;
grant select, insert, delete on public.clinic_invites to authenticated;
