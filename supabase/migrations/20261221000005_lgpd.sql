-- Agenda do Dente: LGPD (registro de atividades, exclusão de consultório).

-- Registro de atividades: quem fez o quê, quando. Guarda só os NOMES dos campos alterados,
-- nunca os valores, para não duplicar dados sensíveis.
create table public.audit_log (
  id bigint generated always as identity primary key,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  user_email text,
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_clinic_time_idx on public.audit_log(clinic_id, created_at desc);
create index audit_log_entity_idx on public.audit_log(entity_id);

alter table public.audit_log enable row level security;
create policy audit_select on public.audit_log for select to authenticated
  using (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]));
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;

create or replace function public.audit_row()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) else null end;
  v_new jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) else null end;
  v_row jsonb := coalesce(v_new, v_old);
  v_changed text[];
  v_clinic uuid := (v_row ->> 'clinic_id')::uuid;
  v_id uuid;
begin
  if tg_table_name = 'clinics' then v_clinic := (v_row ->> 'id')::uuid; end if;
  v_id := case when tg_table_name = 'clinic_members' then (v_row ->> 'user_id')::uuid else (v_row ->> 'id')::uuid end;

  if tg_op = 'UPDATE' then
    select array_agg(k order by k) into v_changed
    from jsonb_object_keys(v_new) k
    where k not in ('updated_at') and v_new -> k is distinct from v_old -> k;
    if v_changed is null then return new; end if;
  end if;

  -- Exclusão em cascata de um consultório inteiro não precisa de registro.
  if tg_op = 'DELETE' and tg_table_name <> 'clinics'
     and not exists (select 1 from public.clinics where id = v_clinic) then
    return old;
  end if;
  if tg_op = 'DELETE' and tg_table_name = 'clinics' then return old; end if;

  insert into public.audit_log (clinic_id, user_id, user_email, action, entity, entity_id, details)
  values (
    v_clinic,
    auth.uid(),
    nullif(auth.jwt() ->> 'email', ''),
    lower(tg_op),
    tg_table_name,
    v_id,
    case when v_changed is not null then jsonb_build_object('campos', to_jsonb(v_changed)) else '{}'::jsonb end
  );
  return coalesce(new, old);
end;
$$;

create trigger audit_patients after insert or update or delete on public.patients
  for each row execute function public.audit_row();
create trigger audit_appointments after insert or update or delete on public.appointments
  for each row execute function public.audit_row();
create trigger audit_dentists after insert or update or delete on public.dentists
  for each row execute function public.audit_row();
create trigger audit_members after insert or update or delete on public.clinic_members
  for each row execute function public.audit_row();
create trigger audit_clinics after update on public.clinics
  for each row execute function public.audit_row();

-- Eventos que não são alteração de tabela (exportações, visualização de ficha).
create or replace function public.log_event(p_clinic uuid, p_action text, p_entity text, p_entity_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_clinic_member(p_clinic) then raise exception 'not_allowed'; end if;
  if p_action not in ('view', 'export') then raise exception 'invalid_action'; end if;
  insert into public.audit_log (clinic_id, user_id, user_email, action, entity, entity_id)
  values (p_clinic, auth.uid(), nullif(auth.jwt() ->> 'email', ''), p_action, p_entity, p_entity_id);
end;
$$;
revoke all on function public.log_event(uuid, text, text, uuid) from public, anon;
grant execute on function public.log_event(uuid, text, text, uuid) to authenticated;

-- Encerramento: o dono apaga o consultório e TODOS os seus dados (confirmando pelo nome).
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
  delete from public.clinics where id = p_clinic;
end;
$$;
revoke all on function public.delete_clinic(uuid, text) from public, anon;
grant execute on function public.delete_clinic(uuid, text) to authenticated;
