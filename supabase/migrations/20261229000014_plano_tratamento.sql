-- Agenda do Dente: tabela de procedimentos com valores e plano de tratamento.
--
-- Regras principais:
--  * Dono(a) e administrador(a) definem a tabela de procedimentos e valores; a equipe toda a vê.
--  * O plano é dado clínico: lê quem pode ver o prontuário, escreve só dentista com login ligado e CRO.
--  * Nome e valor são copiados para o plano: mudar a tabela não altera planos já montados.
--  * Cada aceite do paciente guarda uma versão fixa. Mudar valor ou etapas depois exige novo aceite.
--  * A recepção não lê o plano. Para agendar, ela recebe só o nome da etapa e as sessões, sem valores.
--  * Concluir a consulta atualiza de uma vez a ficha, o odontograma e o andamento do plano.

do $$
begin
  if to_regclass('public.rooms') is null
     or not exists (select 1 from information_schema.columns
                    where table_schema = 'public' and table_name = 'clinical_entries' and column_name = 'teeth') then
    raise exception 'Rode antes os arquivos 20261229000012_odontograma.sql e 20261229000013_salas.sql.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Tabela de procedimentos e valores
-- ---------------------------------------------------------------------------
create table public.clinic_procedures (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  -- Vazio: ainda sem valor definido; o dentista informa ao montar o plano.
  price_cents int check (price_cents between 0 and 100000000),
  -- Como aparece no odontograma. Vazio: não marca dente (ex.: limpeza, avaliação).
  treatment text check (treatment in
    ('restoration', 'sealant', 'veneer', 'crown', 'root_canal', 'scaling', 'implant', 'extraction', 'other')),
  created_at timestamptz not null default now(),
  unique (clinic_id, id)
);
create unique index clinic_procedures_name_key on public.clinic_procedures (clinic_id, lower(trim(name)));

alter table public.clinic_procedures enable row level security;
create policy clinic_procedures_select on public.clinic_procedures for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy clinic_procedures_write on public.clinic_procedures for all to authenticated
  using (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]))
  with check (public.has_clinic_role(clinic_id, array['owner','admin']::public.member_role[]));
revoke all on public.clinic_procedures from anon, authenticated;
grant select, insert, update, delete on public.clinic_procedures to authenticated;

-- Cada consultório começa com a lista "Procedimentos mais comuns" que já tinha, sem valores.
create or replace function public.seed_clinic_procedures(p_clinic uuid)
returns void
language sql volatile security definer set search_path = ''
as $$
  insert into public.clinic_procedures (clinic_id, name, treatment)
  select c.id, left(trim(p.name), 120),
    case
      when p.name ilike '%restaura%' then 'restoration'
      when p.name ilike 'canal%' or p.name ilike '%endodon%' then 'root_canal'
      when p.name ilike '%extra%o%' then 'extraction'
      when p.name ilike '%implante%' then 'implant'
      when p.name ilike '%coroa%' then 'crown'
      when p.name ilike '%faceta%' then 'veneer'
      when p.name ilike '%selante%' then 'sealant'
      when p.name ilike '%raspagem%' then 'scaling'
    end
  from public.clinics c, unnest(c.procedures) as p(name)
  where c.id = p_clinic and trim(coalesce(p.name, '')) <> ''
  on conflict do nothing;
$$;
revoke execute on function public.seed_clinic_procedures(uuid) from public, anon, authenticated;
select public.seed_clinic_procedures(id) from public.clinics;

create or replace function public.clinics_seed_procedures()
returns trigger
language plpgsql security definer set search_path = ''
as $$ begin perform public.seed_clinic_procedures(new.id); return new; end; $$;
revoke execute on function public.clinics_seed_procedures() from public, anon, authenticated;
create trigger clinics_seed_procedures after insert on public.clinics
  for each row execute function public.clinics_seed_procedures();

-- ---------------------------------------------------------------------------
-- Plano, etapas, versões aceitas e sessões feitas
-- ---------------------------------------------------------------------------
create table public.treatment_plans (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null,
  -- Dentista responsável, que assina o documento.
  dentist_id uuid,
  dentist_name text not null,
  dentist_cro text not null,
  -- draft: aguarda aceite (novo ou alterado); accepted: em andamento; finished: tudo feito; cancelled: encerrado.
  status text not null default 'draft' check (status in ('draft', 'accepted', 'finished', 'cancelled')),
  -- Quantas vezes o paciente já aceitou.
  version int not null default 0,
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  -- Sai no documento impresso.
  notes text check (char_length(notes) <= 2000),
  cancel_reason text check (char_length(cancel_reason) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz not null default now(),
  unique (clinic_id, id),
  foreign key (clinic_id, patient_id) references public.patients(clinic_id, id) on delete cascade,
  foreign key (clinic_id, dentist_id) references public.dentists(clinic_id, id) on delete set null (dentist_id)
);
create index treatment_plans_patient_idx on public.treatment_plans(patient_id, created_at desc);

create table public.treatment_plan_items (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  plan_id uuid not null,
  position int not null,
  procedure_id uuid,
  name text not null,
  treatment text,
  tooth int check (tooth::text ~ '^([1-4][1-8]|[5-8][1-5])$'),
  points jsonb not null default '[]'::jsonb,
  -- Quem vai fazer (opcional).
  dentist_id uuid,
  sessions int not null default 1 check (sessions between 1 and 60),
  sessions_done int not null default 0 check (sessions_done >= 0),
  -- Valor da tabela no dia em que a etapa entrou, e o valor cobrado neste plano.
  list_price_cents int,
  price_cents int not null check (price_cents between 0 and 100000000),
  accepted_at timestamptz,
  completed_at timestamptz,
  removed_at timestamptz,
  unique (clinic_id, id),
  foreign key (clinic_id, plan_id) references public.treatment_plans(clinic_id, id) on delete cascade,
  foreign key (clinic_id, procedure_id) references public.clinic_procedures(clinic_id, id) on delete set null (procedure_id),
  foreign key (clinic_id, dentist_id) references public.dentists(clinic_id, id) on delete set null (dentist_id)
);
create index treatment_plan_items_plan_idx on public.treatment_plan_items(plan_id, position);

create table public.treatment_plan_versions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  plan_id uuid not null,
  patient_id uuid not null,
  number int not null,
  accepted_on date not null,
  accepted_by text not null check (char_length(trim(accepted_by)) between 1 and 160),
  dentist_name text not null,
  dentist_cro text not null,
  total_cents bigint not null,
  discount_cents bigint not null,
  notes text,
  items jsonb not null,
  fingerprint text not null,
  -- Paciente e consultório como estavam no aceite.
  snapshot jsonb not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (plan_id, number),
  foreign key (clinic_id, plan_id) references public.treatment_plans(clinic_id, id) on delete cascade
);
create index treatment_plan_versions_patient_idx on public.treatment_plan_versions(patient_id);

create table public.treatment_plan_sessions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  item_id uuid not null,
  appointment_id uuid references public.appointments(id) on delete set null,
  done_on date not null,
  finished boolean not null,
  -- Conclusão desfeita: a sessão não conta mais, mas continua guardada.
  voided_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (clinic_id, item_id) references public.treatment_plan_items(clinic_id, id) on delete cascade
);
create index treatment_plan_sessions_item_idx on public.treatment_plan_sessions(item_id);
create unique index treatment_plan_sessions_once on public.treatment_plan_sessions(item_id, appointment_id)
  where voided_at is null;

alter table public.treatment_plans enable row level security;
alter table public.treatment_plan_items enable row level security;
alter table public.treatment_plan_versions enable row level security;
alter table public.treatment_plan_sessions enable row level security;
create policy plans_select on public.treatment_plans for select to authenticated
  using (public.can_view_clinical(clinic_id));
create policy plan_items_select on public.treatment_plan_items for select to authenticated
  using (public.can_view_clinical(clinic_id));
create policy plan_versions_select on public.treatment_plan_versions for select to authenticated
  using (public.can_view_clinical(clinic_id));
create policy plan_sessions_select on public.treatment_plan_sessions for select to authenticated
  using (public.can_view_clinical(clinic_id));
-- Só leitura: toda escrita passa pelas funções abaixo.
revoke all on public.treatment_plans, public.treatment_plan_items, public.treatment_plan_versions,
  public.treatment_plan_sessions from anon, authenticated;
grant select on public.treatment_plans, public.treatment_plan_items, public.treatment_plan_versions,
  public.treatment_plan_sessions to authenticated;

create trigger audit_clinic_procedures after insert or update or delete on public.clinic_procedures
  for each row execute function public.audit_row();
create trigger audit_plans after insert or update or delete on public.treatment_plans
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Consulta ligada a uma etapa do plano, ou o motivo de não ter plano
-- ---------------------------------------------------------------------------
alter table public.appointments
  add column plan_item_id uuid,
  add column no_plan_reason text check (no_plan_reason in ('evaluation', 'urgency', 'followup', 'other')),
  add column no_plan_note text check (char_length(no_plan_note) <= 200),
  -- Registro do prontuário criado na conclusão. Enquanto existir, a consulta não é reaberta sem desfazer.
  add column conclusion_entry_id uuid references public.clinical_entries(id) on delete set null,
  add constraint appointments_plan_item_fkey foreign key (clinic_id, plan_item_id)
    references public.treatment_plan_items(clinic_id, id) on delete set null (plan_item_id),
  add constraint appointments_plan_or_reason check (plan_item_id is null or no_plan_reason is null);
create index appointments_plan_item_idx on public.appointments(plan_item_id) where plan_item_id is not null;

-- Consultas que ocupam uma sessão da etapa: marcadas, ou atendidas sem o dentista ter concluído.
create or replace function public.plan_item_booked(p_item uuid, p_except uuid)
returns int
language sql stable security definer set search_path = ''
as $$
  select count(*)::int from public.appointments a
  where a.plan_item_id = p_item and a.id is distinct from p_except
    and (a.status in ('scheduled', 'confirmed') or (a.status = 'done' and a.conclusion_entry_id is null));
$$;
revoke execute on function public.plan_item_booked(uuid, uuid) from public, anon, authenticated;

create or replace function public.appointment_plan_check()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare i public.treatment_plan_items; v_patient uuid; v_status text;
begin
  if new.plan_item_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.plan_item_id is not distinct from old.plan_item_id
     and new.patient_id = old.patient_id
     and (old.status in ('scheduled', 'confirmed') or new.status not in ('scheduled', 'confirmed')) then
    return new;
  end if;
  -- Trava a etapa: duas pessoas não marcam a mesma sessão ao mesmo tempo.
  select * into i from public.treatment_plan_items where id = new.plan_item_id and clinic_id = new.clinic_id for update;
  if not found then raise exception 'etapa_indisponivel'; end if;
  select patient_id, status into v_patient, v_status from public.treatment_plans where id = i.plan_id;
  if v_patient <> new.patient_id then raise exception 'etapa_indisponivel'; end if;
  if new.status in ('scheduled', 'confirmed') and (
    v_status not in ('accepted', 'draft') or i.accepted_at is null or i.removed_at is not null
    or i.completed_at is not null
    or i.sessions_done + public.plan_item_booked(i.id, new.id) >= i.sessions
  ) then
    raise exception 'etapa_indisponivel';
  end if;
  return new;
end;
$$;
revoke execute on function public.appointment_plan_check() from public, anon, authenticated;
create trigger appointments_plan_check before insert or update on public.appointments
  for each row execute function public.appointment_plan_check();

-- Depois de concluída pelo dentista, a consulta só muda de situação ou de etapa com undo_conclusion().
-- Roda com o papel de quem chama ("security invoker"): as funções daqui passam, o navegador não.
create or replace function public.appointment_conclusion_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    if new.conclusion_entry_id is not null then raise exception 'not_allowed'; end if;
    return new;
  end if;
  if new.conclusion_entry_id is distinct from old.conclusion_entry_id then raise exception 'not_allowed'; end if;
  if old.conclusion_entry_id is not null and (
    new.status <> old.status or new.plan_item_id is distinct from old.plan_item_id
    or new.no_plan_reason is distinct from old.no_plan_reason or new.patient_id <> old.patient_id
  ) then
    raise exception 'consulta_concluida';
  end if;
  return new;
end;
$$;
create trigger appointments_conclusion_guard before insert or update on public.appointments
  for each row execute function public.appointment_conclusion_guard();

-- ---------------------------------------------------------------------------
-- Funções internas
-- ---------------------------------------------------------------------------
create or replace function public.plan_item_label(p_name text, p_tooth int)
returns text language sql immutable set search_path = ''
as $$ select p_name || case when p_tooth is null then '' else ', dente ' || p_tooth end; $$;

-- Marcações do odontograma a partir das etapas. Junta etapas do mesmo dente e tratamento.
create or replace function public.plan_marks(p_items jsonb, p_status text)
returns jsonb language sql immutable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'tooth', g.tooth, 'treatment', g.treatment, 'status', p_status,
      'points', (
        select coalesce(jsonb_agg(o.pt order by o.n), '[]'::jsonb)
        from unnest(array['O','M','D','V','L','R']) with ordinality as o(pt, n)
        where exists (
          select 1 from jsonb_array_elements(p_items) x
          where (x ->> 'tooth')::int = g.tooth and x ->> 'treatment' = g.treatment and (x -> 'points') ? o.pt
        )
      )) order by g.tooth, g.treatment), '[]'::jsonb)
  from (
    select distinct (x ->> 'tooth')::int as tooth, x ->> 'treatment' as treatment
    from jsonb_array_elements(p_items) x
    where x ->> 'tooth' is not null and x ->> 'treatment' is not null
  ) g;
$$;

-- Etapas do plano em jsonb, na ordem.
create or replace function public.plan_items_json(p_plan uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id, 'name', i.name, 'treatment', i.treatment, 'tooth', i.tooth, 'points', i.points,
    'sessions', i.sessions, 'price_cents', i.price_cents, 'completed', i.completed_at is not null
  ) order by i.position), '[]'::jsonb)
  from public.treatment_plan_items i where i.plan_id = p_plan and i.removed_at is null;
$$;

-- O que o paciente aceita: etapas, dentes e valores. Ordem, sessões e dentista não pedem novo aceite.
create or replace function public.plan_fingerprint(p_plan uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select md5(p.discount_cents || '|' || coalesce((
    select string_agg(concat_ws(':', i.id, i.tooth, i.points::text, i.price_cents), ',' order by i.id)
    from public.treatment_plan_items i where i.plan_id = p.id and i.removed_at is null), ''))
  from public.treatment_plans p where p.id = p_plan;
$$;

-- Situação do plano conforme o último aceite e o que falta fazer.
create or replace function public.refresh_plan_status(p_plan uuid)
returns void language sql volatile security definer set search_path = ''
as $$
  update public.treatment_plans p set status = case
    when not exists (
      select 1 from public.treatment_plan_versions v
      where v.plan_id = p.id and v.number = p.version and v.fingerprint = public.plan_fingerprint(p.id)
    ) then 'draft'
    when exists (
      select 1 from public.treatment_plan_items i
      where i.plan_id = p.id and i.removed_at is null and i.completed_at is null
    ) then 'accepted'
    else 'finished' end
  where p.id = p_plan and p.status <> 'cancelled';
$$;
revoke execute on function public.plan_items_json(uuid) from public, anon, authenticated;
revoke execute on function public.plan_fingerprint(uuid) from public, anon, authenticated;
revoke execute on function public.refresh_plan_status(uuid) from public, anon, authenticated;
revoke execute on function public.plan_marks(jsonb, text) from public, anon, authenticated;
revoke execute on function public.plan_item_label(text, int) from public, anon, authenticated;

-- Só dentista do consultório, com login ligado e CRO.
create or replace function public.require_plan_dentist(p_clinic uuid, p_dentist uuid)
returns public.dentists
language plpgsql stable security definer set search_path = ''
as $$
declare d public.dentists;
begin
  if p_clinic is null or p_dentist is null or not public.can_write_clinical(p_clinic, p_dentist) then
    raise exception 'not_allowed';
  end if;
  select * into d from public.dentists where id = p_dentist;
  if d.cro is null then raise exception 'cro_obrigatorio'; end if;
  return d;
end;
$$;
revoke execute on function public.require_plan_dentist(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Montar e alterar o plano
-- p_items: [{id?, procedure_id?, tooth?, points?, dentist_id?, sessions, price_cents}], na ordem.
-- ---------------------------------------------------------------------------
create or replace function public.save_treatment_plan(
  p_plan uuid, p_patient uuid, p_dentist uuid, p_items jsonb, p_discount_cents bigint, p_notes text
)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_clinic uuid;
  d public.dentists;
  pl public.treatment_plans;
  x jsonb;
  cur public.treatment_plan_items;
  pr public.clinic_procedures;
  v_pos int := 0;
  v_keep uuid[] := '{}';
  v_id uuid;
  v_tooth int;
  v_points jsonb;
  v_price int;
  v_sessions int;
  v_treatment text;
  v_subtotal bigint;
begin
  select clinic_id into v_clinic from public.patients where id = p_patient;
  d := public.require_plan_dentist(v_clinic, p_dentist);
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'plano_vazio';
  end if;
  if jsonb_array_length(p_items) > 100 then raise exception 'plano_invalido'; end if;

  if p_plan is null then
    insert into public.treatment_plans (clinic_id, patient_id, dentist_id, dentist_name, dentist_cro, created_by)
    values (v_clinic, p_patient, d.id, d.full_name, 'CRO-' || d.cro_uf || ' ' || d.cro, auth.uid())
    returning * into pl;
  else
    select * into pl from public.treatment_plans
      where id = p_plan and clinic_id = v_clinic and patient_id = p_patient for update;
    if not found then raise exception 'nao_encontrado'; end if;
    if pl.status = 'cancelled' then raise exception 'plano_encerrado'; end if;
  end if;

  for x in select * from jsonb_array_elements(p_items) loop
    v_pos := v_pos + 1;
    begin
      v_id := (x ->> 'id')::uuid;
      v_price := (x ->> 'price_cents')::int;
      v_sessions := (x ->> 'sessions')::int;
      v_tooth := (x ->> 'tooth')::int;
    exception when others then raise exception 'plano_invalido';
    end;
    if v_price is null then raise exception 'plano_sem_valor'; end if;
    if v_price not between 0 and 100000000 or v_sessions is null or v_sessions not between 1 and 60 then
      raise exception 'plano_invalido';
    end if;

    if v_id is not null then
      select * into cur from public.treatment_plan_items
        where id = v_id and plan_id = pl.id and removed_at is null for update;
      if not found or v_id = any (v_keep) then raise exception 'plano_invalido'; end if;
      v_keep := v_keep || v_id;
      -- Etapa concluída não muda mais, só de lugar na lista.
      if cur.completed_at is not null then
        update public.treatment_plan_items set position = v_pos where id = v_id;
        continue;
      end if;
      if v_sessions <= cur.sessions_done then raise exception 'sessoes_insuficientes'; end if;
      v_treatment := cur.treatment;
      if cur.sessions_done > 0 then v_tooth := cur.tooth; end if;
    else
      begin
        select * into pr from public.clinic_procedures
          where id = (x ->> 'procedure_id')::uuid and clinic_id = v_clinic;
      exception when others then raise exception 'plano_invalido';
      end;
      if not found then raise exception 'procedimento_removido'; end if;
      v_treatment := pr.treatment;
    end if;

    -- Pontos do dente, com a mesma regra do odontograma.
    v_points := case
      when v_tooth is null or v_treatment is null or v_treatment in ('crown', 'implant', 'extraction') then '[]'::jsonb
      when v_treatment = 'root_canal' then '["R"]'::jsonb
      else coalesce(x -> 'points', '[]'::jsonb) end;
    if v_tooth is not null and not public.valid_tooth_marks(jsonb_build_array(jsonb_build_object(
         'tooth', v_tooth, 'points', v_points, 'treatment', coalesce(v_treatment, 'other'), 'status', 'todo'))) then
      raise exception 'plano_invalido';
    end if;
    if v_tooth is not null and v_treatment in ('restoration', 'scaling', 'sealant', 'veneer', 'other')
       and jsonb_array_length(v_points) = 0 then
      raise exception 'plano_sem_pontos';
    end if;

    begin
      if v_id is not null then
        update public.treatment_plan_items
           set position = v_pos, tooth = v_tooth, points = v_points, sessions = v_sessions, price_cents = v_price,
               dentist_id = (x ->> 'dentist_id')::uuid
         where id = v_id;
      else
        insert into public.treatment_plan_items
          (clinic_id, plan_id, position, procedure_id, name, treatment, tooth, points, dentist_id, sessions, list_price_cents, price_cents)
        values (v_clinic, pl.id, v_pos, pr.id, trim(pr.name), v_treatment, v_tooth, v_points,
                (x ->> 'dentist_id')::uuid, v_sessions, pr.price_cents, v_price)
        returning id into v_id;
        v_keep := v_keep || v_id;
      end if;
    exception when foreign_key_violation or invalid_text_representation then raise exception 'plano_invalido';
    end;
  end loop;

  -- Etapas que saíram da lista.
  for cur in select * from public.treatment_plan_items
             where plan_id = pl.id and removed_at is null and id <> all (v_keep) for update loop
    if cur.sessions_done > 0 or cur.completed_at is not null then raise exception 'etapa_em_andamento'; end if;
    if public.plan_item_booked(cur.id, null) > 0 then raise exception 'etapa_com_consulta'; end if;
    if cur.accepted_at is null and not exists (select 1 from public.appointments where plan_item_id = cur.id) then
      delete from public.treatment_plan_items where id = cur.id;
    else
      update public.treatment_plan_items set removed_at = now() where id = cur.id;
    end if;
  end loop;

  select sum(price_cents) into v_subtotal from public.treatment_plan_items where plan_id = pl.id and removed_at is null;
  if coalesce(p_discount_cents, 0) not between 0 and v_subtotal then raise exception 'desconto_invalido'; end if;
  update public.treatment_plans
     set discount_cents = coalesce(p_discount_cents, 0), notes = nullif(left(trim(p_notes), 2000), ''),
         edited_at = clock_timestamp()
   where id = pl.id;
  perform public.refresh_plan_status(pl.id);
  return pl.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Aceite do paciente: guarda a versão, registra na ficha e marca o odontograma
-- ---------------------------------------------------------------------------
create or replace function public.accept_treatment_plan(p_plan uuid, p_dentist uuid, p_accepted_by text, p_accepted_on date)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  pl public.treatment_plans;
  d public.dentists;
  c public.clinics;
  pa public.patients;
  v_items jsonb;
  v_pending jsonb;
  v_before jsonb;
  v_cleared jsonb;
  v_list text;
begin
  select * into pl from public.treatment_plans where id = p_plan for update;
  d := public.require_plan_dentist(pl.clinic_id, p_dentist);
  if pl.status = 'cancelled' then raise exception 'plano_encerrado'; end if;
  if pl.status <> 'draft' then raise exception 'plano_ja_aprovado'; end if;
  if coalesce(trim(p_accepted_by), '') = '' or p_accepted_on is null then raise exception 'campos_obrigatorios'; end if;
  select * into c from public.clinics where id = pl.clinic_id;
  select * into pa from public.patients where id = pl.patient_id;
  if p_accepted_on > (now() at time zone c.timezone)::date then raise exception 'data_futura'; end if;

  v_items := public.plan_items_json(pl.id);
  select coalesce(jsonb_agg(x), '[]'::jsonb) into v_pending
    from jsonb_array_elements(v_items) x where not (x ->> 'completed')::boolean;

  -- O que o aceite anterior deixou "a tratar" e não está mais no plano sai do odontograma.
  select coalesce(jsonb_agg(x), '[]'::jsonb) into v_before
    from public.treatment_plan_versions v, jsonb_array_elements(v.items) x
    join public.treatment_plan_items i on i.id = (x ->> 'id')::uuid and i.completed_at is null
   where v.plan_id = pl.id and v.number = pl.version;
  select coalesce(jsonb_agg(m || jsonb_build_object('points', left_points)), '[]'::jsonb) into v_cleared
    from (
      select m, n,
        (select coalesce(jsonb_agg(pt), '[]'::jsonb) from jsonb_array_elements(m -> 'points') pt
          where n is null or not (n -> 'points') @> jsonb_build_array(pt)) as left_points
      from jsonb_array_elements(public.plan_marks(v_before, 'cleared')) m
      left join jsonb_array_elements(public.plan_marks(v_pending, 'todo')) n
        on n -> 'tooth' = m -> 'tooth' and n -> 'treatment' = m -> 'treatment'
    ) q
   where n is null or jsonb_array_length(left_points) > 0;

  update public.treatment_plan_items set accepted_at = coalesce(accepted_at, now())
   where plan_id = pl.id and removed_at is null;
  insert into public.treatment_plan_versions
    (clinic_id, plan_id, patient_id, number, accepted_on, accepted_by, dentist_name, dentist_cro,
     total_cents, discount_cents, notes, items, fingerprint, snapshot, created_by)
  values (
    pl.clinic_id, pl.id, pl.patient_id, pl.version + 1, p_accepted_on, trim(p_accepted_by), pl.dentist_name, pl.dentist_cro,
    (select coalesce(sum((x ->> 'price_cents')::bigint), 0) from jsonb_array_elements(v_items) x) - pl.discount_cents,
    pl.discount_cents, pl.notes, v_items, public.plan_fingerprint(pl.id),
    jsonb_build_object(
      'patient', jsonb_build_object('full_name', pa.full_name, 'cpf', pa.cpf, 'guardian_name', pa.guardian_name),
      'clinic', jsonb_build_object('name', c.name, 'phone', c.phone, 'address', c.address)),
    auth.uid());
  update public.treatment_plans set version = pl.version + 1 where id = pl.id;
  perform public.refresh_plan_status(pl.id);

  select string_agg(n || '. ' || public.plan_item_label(x ->> 'name', (x ->> 'tooth')::int)
                    || case when (x ->> 'completed')::boolean then ' (já concluída)' else '' end, E'\n' order by n)
    into v_list from jsonb_array_elements(v_items) with ordinality as t(x, n);
  insert into public.clinical_entries (clinic_id, patient_id, dentist_id, dentist_name, dentist_cro, kind, entry_date, description, teeth)
  values (pl.clinic_id, pl.patient_id, d.id, '', '', 'plan', p_accepted_on,
    left(case when pl.version = 0 then 'Plano de tratamento' else 'Alteração do plano de tratamento' end
      || ' aceito por ' || trim(p_accepted_by) || E'.\nEtapas:\n' || v_list, 8000),
    v_cleared || public.plan_marks(v_pending, 'todo'));
end;
$$;

-- Encerrar sem terminar. O que foi feito continua na ficha; o que faltava sai do odontograma.
create or replace function public.cancel_treatment_plan(p_plan uuid, p_dentist uuid, p_reason text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  pl public.treatment_plans;
  d public.dentists;
  v_before jsonb;
begin
  select * into pl from public.treatment_plans where id = p_plan for update;
  d := public.require_plan_dentist(pl.clinic_id, p_dentist);
  if pl.status in ('cancelled', 'finished') then raise exception 'plano_encerrado'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'campos_obrigatorios'; end if;
  perform 1 from public.treatment_plan_items where plan_id = pl.id for update;
  if exists (select 1 from public.treatment_plan_items i where i.plan_id = pl.id and public.plan_item_booked(i.id, null) > 0) then
    raise exception 'etapa_com_consulta';
  end if;
  update public.treatment_plans
     set status = 'cancelled', cancel_reason = left(trim(p_reason), 500), edited_at = clock_timestamp()
   where id = pl.id;
  if pl.version = 0 then return; end if;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into v_before
    from public.treatment_plan_versions v, jsonb_array_elements(v.items) x
    join public.treatment_plan_items i on i.id = (x ->> 'id')::uuid and i.completed_at is null
   where v.plan_id = pl.id and v.number = pl.version;
  insert into public.clinical_entries (clinic_id, patient_id, dentist_id, dentist_name, dentist_cro, kind, entry_date, description, teeth)
  values (pl.clinic_id, pl.patient_id, d.id, '', '', 'plan',
    (now() at time zone (select timezone from public.clinics where id = pl.clinic_id))::date,
    'Plano de tratamento encerrado antes do fim. Motivo: ' || left(trim(p_reason), 500),
    public.plan_marks(v_before, 'cleared'));
end;
$$;

-- ---------------------------------------------------------------------------
-- Etapas para agendar: a equipe toda vê só o nome e as sessões, sem valores nem observações.
-- p_appointment: consulta em edição, para ela não contar contra si mesma.
-- ---------------------------------------------------------------------------
create or replace function public.plan_steps(p_patient uuid, p_appointment uuid default null)
returns table (id uuid, plan_id uuid, label text, dentist_id uuid, sessions int, sessions_done int, completed boolean, available boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_clinic_member((select p.clinic_id from public.patients p where p.id = p_patient)) then
    raise exception 'not_allowed';
  end if;
  return query
  select i.id, i.plan_id, public.plan_item_label(i.name, i.tooth), i.dentist_id, i.sessions, i.sessions_done, i.completed_at is not null,
         i.completed_at is null and i.sessions_done + public.plan_item_booked(i.id, p_appointment) < i.sessions
  from public.treatment_plan_items i
  join public.treatment_plans p on p.id = i.plan_id
  where p.patient_id = p_patient and (
    (p.status in ('accepted', 'draft') and i.accepted_at is not null and i.removed_at is null and i.completed_at is null)
    or i.id = (select a.plan_item_id from public.appointments a where a.id = p_appointment and a.patient_id = p_patient)
  )
  order by p.created_at, i.position;
end;
$$;

-- ---------------------------------------------------------------------------
-- Concluir a consulta: ficha, odontograma e plano mudam juntos ou nada muda.
-- p_steps: [{"id": etapa, "finished": true|false}], só o que foi feito.
-- ---------------------------------------------------------------------------
create or replace function public.conclude_appointment(
  p_appointment uuid, p_steps jsonb, p_description text, p_reason text, p_reason_note text
)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a public.appointments;
  d public.dentists;
  i public.treatment_plan_items;
  x jsonb;
  v_day date;
  v_finished boolean;
  v_done int;
  v_items uuid[] := '{}';
  v_plans uuid[] := '{}';
  v_labels text[] := '{}';
  v_lines text[] := '{}';
  v_finished_items jsonb := '[]'::jsonb;
  v_entry uuid;
  v_text text := nullif(trim(coalesce(p_description, '')), '');
  v_reasons jsonb := '{"evaluation":"avaliação","urgency":"urgência","followup":"retorno","other":"outro"}'::jsonb;
begin
  select * into a from public.appointments where id = p_appointment for update;
  if not found or not public.can_write_clinical(a.clinic_id, a.dentist_id) then raise exception 'not_allowed'; end if;
  if a.status not in ('scheduled', 'confirmed', 'done') then raise exception 'consulta_nao_ativa'; end if;
  if a.conclusion_entry_id is not null then raise exception 'atendimento_ja_registrado'; end if;
  if jsonb_typeof(p_steps) is distinct from 'array' then raise exception 'plano_invalido'; end if;
  select * into d from public.dentists where id = a.dentist_id;
  v_day := (a.starts_at at time zone (select timezone from public.clinics where id = a.clinic_id))::date;

  if jsonb_array_length(p_steps) = 0 then
    if p_reason is null or not v_reasons ? p_reason then raise exception 'motivo_obrigatorio'; end if;
    if p_reason = 'other' and coalesce(trim(p_reason_note), '') = '' then raise exception 'motivo_obrigatorio'; end if;
    v_lines := array['Atendimento sem etapa do plano. Motivo: '
      || case when p_reason = 'other' then left(trim(p_reason_note), 200) else v_reasons ->> p_reason end || '.'];
  end if;

  for x in select * from jsonb_array_elements(p_steps) loop
    v_finished := coalesce((x ->> 'finished')::boolean, false);
    select it.* into i from public.treatment_plan_items it
      join public.treatment_plans p on p.id = it.plan_id
     where it.id = (x ->> 'id')::uuid and it.clinic_id = a.clinic_id and p.patient_id = a.patient_id
       and p.status in ('accepted', 'draft')
       for update of it;
    if not found or i.accepted_at is null or i.removed_at is not null or i.completed_at is not null
       or i.id = any (v_items) then
      raise exception 'etapa_indisponivel';
    end if;
    v_done := i.sessions_done + 1;
    update public.treatment_plan_items
       set sessions_done = v_done,
           completed_at = case when v_finished then now() end,
           -- Ainda não terminou: precisa sobrar pelo menos mais uma sessão.
           sessions = case when v_finished then sessions else least(60, greatest(sessions, v_done + 1)) end
     where id = i.id;
    v_items := v_items || i.id;
    v_plans := v_plans || i.plan_id;
    v_labels := v_labels || public.plan_item_label(i.name, i.tooth);
    v_lines := v_lines || (public.plan_item_label(i.name, i.tooth)
      || case when v_finished then ': etapa concluída' else ': sessão ' || v_done || ' feita, continua' end || '.');
    if v_finished then
      v_finished_items := v_finished_items || jsonb_build_object('tooth', i.tooth, 'treatment', i.treatment, 'points', i.points);
    end if;
  end loop;

  -- Sem CRO não há registro no prontuário. Só passa se não houver nada clínico para guardar.
  if d.cro is not null or cardinality(v_items) > 0 or v_text is not null then
    insert into public.clinical_entries
      (clinic_id, patient_id, dentist_id, dentist_name, dentist_cro, appointment_id, kind, entry_date, procedure, description, teeth)
    values (a.clinic_id, a.patient_id, a.dentist_id, '', '', a.id, 'evolution', v_day,
      left(coalesce(nullif(array_to_string(v_labels, '; '), ''), a.procedure), 300),
      left(array_to_string(v_lines, E'\n') || coalesce(E'\n\n' || v_text, ''), 8000),
      public.plan_marks(v_finished_items, 'done'))
    returning id into v_entry;
  end if;

  insert into public.treatment_plan_sessions (clinic_id, item_id, appointment_id, done_on, finished)
  select a.clinic_id, (s ->> 'id')::uuid, a.id, v_day, coalesce((s ->> 'finished')::boolean, false)
  from jsonb_array_elements(p_steps) s;

  update public.appointments set
    status = 'done',
    conclusion_entry_id = v_entry,
    plan_item_id = case when a.plan_item_id = any (v_items) then a.plan_item_id else v_items[1] end,
    no_plan_reason = case when cardinality(v_items) = 0 then p_reason end,
    no_plan_note = case when cardinality(v_items) = 0 and p_reason = 'other' then left(trim(p_reason_note), 200) end,
    procedure = left(coalesce(nullif(array_to_string(v_labels, '; '), ''), a.procedure), 300)
  where id = a.id;

  perform public.refresh_plan_status(p) from (select distinct unnest(v_plans) as p) q;
end;
$$;

-- Desfazer a conclusão: a consulta volta para "agendada", a sessão deixa de contar e a ficha
-- recebe uma correção ligada ao registro original, que continua guardado.
create or replace function public.undo_conclusion(p_appointment uuid, p_reason text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a public.appointments;
  e public.clinical_entries;
  v_items uuid[];
  v_reason text := left(trim(coalesce(p_reason, '')), 500);
begin
  select * into a from public.appointments where id = p_appointment for update;
  if not found or not public.can_write_clinical(a.clinic_id, a.dentist_id) then raise exception 'not_allowed'; end if;
  if a.conclusion_entry_id is null then raise exception 'nao_encontrado'; end if;
  if v_reason = '' then raise exception 'campos_obrigatorios'; end if;
  select * into e from public.clinical_entries where id = a.conclusion_entry_id;

  with undone as (
    update public.treatment_plan_sessions set voided_at = now()
    where appointment_id = a.id and voided_at is null returning item_id
  ) select coalesce(array_agg(item_id), '{}') into v_items from undone;
  if exists (
    select 1 from public.treatment_plan_items i join public.treatment_plans p on p.id = i.plan_id
    where i.id = any (v_items) and p.status = 'cancelled'
  ) then raise exception 'plano_encerrado'; end if;
  update public.treatment_plan_items i
     set sessions_done = i.sessions_done - 1,
         completed_at = case when exists (
           select 1 from public.treatment_plan_sessions s where s.item_id = i.id and s.finished and s.voided_at is null
         ) then i.completed_at end
   where i.id = any (v_items);

  insert into public.clinical_entries
    (clinic_id, patient_id, dentist_id, dentist_name, dentist_cro, appointment_id, kind, entry_date, procedure, description, teeth, amends_id, amend_reason)
  values (e.clinic_id, e.patient_id, a.dentist_id, '', '', a.id, e.kind, e.entry_date, e.procedure,
    'Conclusão desfeita: este atendimento não vale como realizado.', '[]'::jsonb, e.id, v_reason);

  -- Antes da consulta: ela só volta a ocupar a etapa com o plano reaberto.
  perform public.refresh_plan_status(q.plan_id)
    from (select distinct plan_id from public.treatment_plan_items where id = any (v_items)) q;
  update public.appointments set status = 'scheduled', conclusion_entry_id = null where id = a.id;
end;
$$;

-- Plano aceito também é prontuário: entra na guarda de 20 anos.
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
  then
    raise exception 'prontuario_guarda_legal';
  end if;
  return old;
end;
$$;

revoke all on function public.save_treatment_plan(uuid, uuid, uuid, jsonb, bigint, text) from public, anon;
revoke all on function public.accept_treatment_plan(uuid, uuid, text, date) from public, anon;
revoke all on function public.cancel_treatment_plan(uuid, uuid, text) from public, anon;
revoke all on function public.plan_steps(uuid, uuid) from public, anon;
revoke all on function public.conclude_appointment(uuid, jsonb, text, text, text) from public, anon;
revoke all on function public.undo_conclusion(uuid, text) from public, anon;
grant execute on function public.save_treatment_plan(uuid, uuid, uuid, jsonb, bigint, text) to authenticated;
grant execute on function public.accept_treatment_plan(uuid, uuid, text, date) to authenticated;
grant execute on function public.cancel_treatment_plan(uuid, uuid, text) to authenticated;
grant execute on function public.plan_steps(uuid, uuid) to authenticated;
grant execute on function public.conclude_appointment(uuid, jsonb, text, text, text) to authenticated;
grant execute on function public.undo_conclusion(uuid, text) to authenticated;

-- Avisa a API do Supabase que há tabelas, colunas e funções novas.
notify pgrst, 'reload schema';
