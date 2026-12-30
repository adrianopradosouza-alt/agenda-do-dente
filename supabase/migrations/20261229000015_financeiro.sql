-- Agenda do Dente: área financeira do consultório.
--
-- Regras principais:
--  * Cobrança (charges) tem um total combinado, dividido em parcelas (charge_installments).
--    A soma das parcelas é sempre igual ao total.
--  * Recebimentos (charge_payments) abatem as parcelas na ordem. Nada é apagado: engano é estornado, com motivo.
--  * Cada aceite do plano cria a cobrança ou ajusta a que já existe. O que foi pago nunca muda.
--  * Plano encerrado antes do fim não muda a cobrança sozinho: ela fica "a revisar" pelo dono ou administrador.
--  * Dono(a) e administrador(a) veem tudo. A recepção vê cobranças e recebimentos, registra pagamentos e parcela,
--    mas não muda valores, não estorna e não vê despesas nem o resumo do mês.
--  * Dentista sem esses papéis vê só a situação de cada paciente, pela função patient_charges().

do $$
begin
  if to_regclass('public.treatment_plan_versions') is null then
    raise exception 'Rode antes o arquivo 20261229000014_plano_tratamento.sql.';
  end if;
end $$;

-- Quem cuida do dinheiro no dia a dia, e quem administra.
create or replace function public.can_receive(p_clinic uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select public.has_clinic_role(p_clinic, array['owner','admin','reception']::public.member_role[]); $$;
create or replace function public.can_manage_finance(p_clinic uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select public.has_clinic_role(p_clinic, array['owner','admin']::public.member_role[]); $$;
revoke all on function public.can_receive(uuid) from public, anon;
revoke all on function public.can_manage_finance(uuid) from public, anon;
grant execute on function public.can_receive(uuid) to authenticated;
grant execute on function public.can_manage_finance(uuid) to authenticated;

-- Consultórios em que o usuário vê cobranças. Nas políticas, roda uma vez por consulta, não por linha.
create or replace function public.receiving_clinics()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select clinic_id from public.clinic_members
  where user_id = (select auth.uid()) and role in ('owner', 'admin', 'reception');
$$;
revoke all on function public.receiving_clinics() from public, anon;
grant execute on function public.receiving_clinics() to authenticated;

create or replace function public.clinic_today(p_clinic uuid)
returns date language sql stable security definer set search_path = ''
as $$ select (now() at time zone c.timezone)::date from public.clinics c where c.id = p_clinic; $$;
revoke all on function public.clinic_today(uuid) from public, anon;
grant execute on function public.clinic_today(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
create table public.charges (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null,
  -- Origem: plano de tratamento, consulta sem plano, ou nenhum dos dois.
  plan_id uuid unique,
  appointment_id uuid unique references public.appointments(id) on delete set null,
  description text not null check (char_length(trim(description)) between 1 and 160),
  total_cents bigint not null check (total_cents >= 0),
  -- Plano encerrado antes do fim: falta decidir quanto o paciente deve.
  needs_review boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (clinic_id, id),
  foreign key (clinic_id, patient_id) references public.patients(clinic_id, id) on delete cascade,
  foreign key (clinic_id, plan_id) references public.treatment_plans(clinic_id, id) on delete cascade
);
create index charges_patient_idx on public.charges(patient_id);
create index charges_clinic_idx on public.charges(clinic_id, created_at desc);

create table public.charge_installments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  charge_id uuid not null,
  number int not null,
  due_on date not null,
  amount_cents bigint not null check (amount_cents > 0),
  unique (charge_id, number),
  foreign key (clinic_id, charge_id) references public.charges(clinic_id, id) on delete cascade
);
create index charge_installments_due_idx on public.charge_installments(clinic_id, due_on);

create table public.charge_payments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  charge_id uuid not null,
  -- refund: devolução ao paciente do que ele pagou a mais.
  kind text not null default 'payment' check (kind in ('payment', 'refund')),
  amount_cents bigint not null check (amount_cents > 0),
  paid_on date not null,
  method text not null check (method in ('pix', 'credit', 'debit', 'cash', 'transfer', 'boleto')),
  notes text check (char_length(notes) <= 300),
  voided_at timestamptz,
  void_reason text check (char_length(void_reason) <= 300),
  voided_by uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (clinic_id, charge_id) references public.charges(clinic_id, id) on delete cascade
);
create index charge_payments_charge_idx on public.charge_payments(charge_id);
create index charge_payments_day_idx on public.charge_payments(clinic_id, paid_on);

-- Toda mudança no valor combinado, com o motivo.
create table public.charge_changes (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  charge_id uuid not null,
  old_total_cents bigint not null,
  new_total_cents bigint not null,
  reason text not null check (char_length(reason) between 1 and 300),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (clinic_id, charge_id) references public.charges(clinic_id, id) on delete cascade
);
create index charge_changes_charge_idx on public.charge_changes(charge_id);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  description text not null check (char_length(trim(description)) between 1 and 160),
  category text not null check (category in
    ('rent', 'materials', 'lab', 'staff', 'utilities', 'taxes', 'equipment', 'marketing', 'other')),
  amount_cents bigint not null check (amount_cents between 1 and 100000000),
  due_on date not null,
  paid_on date,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index expenses_due_idx on public.expenses(clinic_id, due_on);
create index expenses_paid_idx on public.expenses(clinic_id, paid_on);

alter table public.charges enable row level security;
alter table public.charge_installments enable row level security;
alter table public.charge_payments enable row level security;
alter table public.charge_changes enable row level security;
alter table public.expenses enable row level security;
create policy charges_select on public.charges for select to authenticated
  using (clinic_id = any (array(select public.receiving_clinics())));
create policy installments_select on public.charge_installments for select to authenticated
  using (clinic_id = any (array(select public.receiving_clinics())));
create policy payments_select on public.charge_payments for select to authenticated
  using (clinic_id = any (array(select public.receiving_clinics())));
create policy changes_select on public.charge_changes for select to authenticated
  using (clinic_id = any (array(select public.receiving_clinics())));
create policy expenses_all on public.expenses for all to authenticated
  using (public.can_manage_finance(clinic_id)) with check (public.can_manage_finance(clinic_id));

-- Cobranças e recebimentos: só leitura, toda escrita passa pelas funções abaixo.
revoke all on public.charges, public.charge_installments, public.charge_payments, public.charge_changes,
  public.expenses from anon, authenticated;
grant select on public.charges, public.charge_installments, public.charge_payments, public.charge_changes to authenticated;
grant select, insert, delete on public.expenses to authenticated;
grant update (description, category, amount_cents, due_on, paid_on) on public.expenses to authenticated;

create trigger audit_charges after insert or update or delete on public.charges
  for each row execute function public.audit_row();
create trigger audit_charge_payments after insert or update or delete on public.charge_payments
  for each row execute function public.audit_row();
create trigger audit_expenses after insert or update or delete on public.expenses
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Situação calculada. As visões respeitam o acesso de quem consulta (security_invoker).
-- ---------------------------------------------------------------------------
create view public.installment_balances with (security_invoker = true) as
select i.id, i.clinic_id, i.charge_id, i.number, i.due_on, i.amount_cents,
  -- Quanto falta desta parcela, com os recebimentos abatidos na ordem.
  least(i.amount_cents, greatest(
    sum(i.amount_cents) over (partition by i.charge_id order by i.number) - coalesce(p.paid, 0), 0))::bigint as open_cents
from public.charge_installments i
left join lateral (
  select sum(case when x.kind = 'refund' then -x.amount_cents else x.amount_cents end) as paid
  from public.charge_payments x where x.charge_id = i.charge_id and x.voided_at is null
) p on true;

create view public.charge_balances with (security_invoker = true) as
select c.id, c.clinic_id, c.patient_id, pa.full_name as patient_name, c.plan_id, c.appointment_id, c.description,
  c.total_cents, c.needs_review, c.created_at,
  p.paid as paid_cents,
  greatest(c.total_cents - p.paid, 0)::bigint as open_cents,
  -- Pagou mais do que deve, depois de o valor diminuir.
  greatest(p.paid - c.total_cents, 0)::bigint as credit_cents,
  case when c.needs_review then 0 else i.overdue end::bigint as overdue_cents,
  case when c.needs_review then null else i.next_due end as next_due_on
from public.charges c
join public.patients pa on pa.id = c.patient_id
join public.clinics cl on cl.id = c.clinic_id
cross join lateral (
  select coalesce(sum(case when x.kind = 'refund' then -x.amount_cents else x.amount_cents end), 0)::bigint as paid
  from public.charge_payments x where x.charge_id = c.id and x.voided_at is null
) p
cross join lateral (
  select coalesce(sum(b.open_cents) filter (where b.due_on < (now() at time zone cl.timezone)::date), 0)::bigint as overdue,
         min(b.due_on) filter (where b.open_cents > 0) as next_due
  from public.installment_balances b where b.charge_id = c.id
) i;

revoke all on public.installment_balances, public.charge_balances from anon, authenticated;
grant select on public.installment_balances, public.charge_balances to authenticated;

-- ---------------------------------------------------------------------------
-- Funções internas
-- ---------------------------------------------------------------------------
create or replace function public.charge_paid(p_charge uuid)
returns bigint language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(case when kind = 'refund' then -amount_cents else amount_cents end), 0)::bigint
  from public.charge_payments where charge_id = p_charge and voided_at is null;
$$;

-- Troca o total e divide de novo só o que falta pagar. As parcelas já pagas ficam como estão.
create or replace function public.schedule_charge(p_charge uuid, p_total bigint, p_installments int, p_first_due date)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_clinic uuid;
  v_keep bigint;
  v_sum bigint := 0;
  v_last int := 0;
  v_rest bigint;
  r record;
begin
  update public.charges set total_cents = p_total, needs_review = false where id = p_charge returning clinic_id into v_clinic;
  v_keep := least(public.charge_paid(p_charge), p_total);
  for r in select * from public.charge_installments where charge_id = p_charge order by number loop
    if v_sum >= v_keep then
      delete from public.charge_installments where id = r.id;
    else
      if v_sum + r.amount_cents > v_keep then
        update public.charge_installments set amount_cents = v_keep - v_sum where id = r.id;
      end if;
      v_sum := least(v_sum + r.amount_cents, v_keep);
      v_last := r.number;
    end if;
  end loop;
  v_rest := p_total - v_sum;
  if v_rest = 0 then return; end if;
  if p_installments is null or p_installments not between 1 and 60 or v_rest < p_installments
     or p_first_due is null or p_first_due not between date '2000-01-01' and date '2100-01-01' then
    raise exception 'parcelas_invalidas';
  end if;
  -- Os centavos que sobram da divisão entram na primeira parcela.
  insert into public.charge_installments (clinic_id, charge_id, number, due_on, amount_cents)
  select v_clinic, p_charge, v_last + n, (p_first_due + make_interval(months => n - 1))::date,
         v_rest / p_installments + case when n = 1 then v_rest % p_installments else 0 end
  from generate_series(1, p_installments) n;
end;
$$;
revoke all on function public.charge_paid(uuid) from public, anon, authenticated;
revoke all on function public.schedule_charge(uuid, bigint, int, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Plano de tratamento: o aceite vira cobrança
-- ---------------------------------------------------------------------------
create or replace function public.plan_version_charge()
returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
declare c public.charges; v_count int; v_due date;
begin
  select * into c from public.charges where plan_id = new.plan_id for update;
  if not found then
    if new.total_cents = 0 then return new; end if;
    insert into public.charges (clinic_id, patient_id, plan_id, description, total_cents, created_by)
    values (new.clinic_id, new.patient_id, new.plan_id, 'Plano de tratamento', new.total_cents, auth.uid())
    returning * into c;
    perform public.schedule_charge(c.id, new.total_cents, 1, new.accepted_on);
    return new;
  end if;
  if c.total_cents = new.total_cents then return new; end if;
  insert into public.charge_changes (clinic_id, charge_id, old_total_cents, new_total_cents, reason, created_by)
  values (c.clinic_id, c.id, c.total_cents, new.total_cents, 'Novo aceite do plano de tratamento', auth.uid());
  -- Mantém a quantidade de parcelas em aberto e o próximo vencimento.
  select count(*), min(due_on) into v_count, v_due
    from public.installment_balances where charge_id = c.id and open_cents > 0;
  perform public.schedule_charge(c.id, new.total_cents,
    case when new.total_cents - public.charge_paid(c.id) < v_count then 1 else greatest(v_count, 1) end,
    coalesce(v_due, new.accepted_on));
  return new;
end;
$$;
revoke all on function public.plan_version_charge() from public, anon, authenticated;
create trigger plan_versions_charge after insert on public.treatment_plan_versions
  for each row execute function public.plan_version_charge();

create or replace function public.plan_cancelled_charge()
returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update public.charges set needs_review = true where plan_id = new.id and total_cents > 0;
  return new;
end;
$$;
revoke all on function public.plan_cancelled_charge() from public, anon, authenticated;
create trigger plans_cancelled_charge after update of status on public.treatment_plans
  for each row when (new.status = 'cancelled' and old.status <> 'cancelled')
  execute function public.plan_cancelled_charge();

-- Aceite com a forma de pagamento combinada: divide o que falta pagar.
create or replace function public.accept_plan_with_terms(
  p_plan uuid, p_dentist uuid, p_accepted_by text, p_accepted_on date, p_installments int, p_first_due date
)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare c public.charges;
begin
  -- Confere a permissão, guarda a versão e, pelo gatilho acima, cria ou ajusta a cobrança.
  perform public.accept_treatment_plan(p_plan, p_dentist, p_accepted_by, p_accepted_on);
  select * into c from public.charges where plan_id = p_plan for update;
  if found then perform public.schedule_charge(c.id, c.total_cents, p_installments, p_first_due); end if;
end;
$$;

-- Planos aceitos que ainda não têm cobrança (os de antes da área financeira). Só o total, sem procedimentos.
create or replace function public.uncharged_plans(p_patient uuid)
returns table (plan_id uuid, accepted_on date, total_cents bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.can_receive((select p.clinic_id from public.patients p where p.id = p_patient)) then
    raise exception 'not_allowed';
  end if;
  return query
  select p.id, v.accepted_on, v.total_cents
  from public.treatment_plans p
  join public.treatment_plan_versions v on v.plan_id = p.id and v.number = p.version
  where p.patient_id = p_patient and p.status <> 'cancelled' and v.total_cents > 0
    and not exists (select 1 from public.charges c where c.plan_id = p.id)
  order by v.accepted_on;
end;
$$;

create or replace function public.charge_plan(p_plan uuid, p_installments int, p_first_due date)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare pl public.treatment_plans; v_total bigint; v_id uuid;
begin
  select * into pl from public.treatment_plans where id = p_plan for update;
  if not found or not public.can_receive(pl.clinic_id) then raise exception 'not_allowed'; end if;
  if exists (select 1 from public.charges where plan_id = pl.id) then raise exception 'plano_ja_cobrado'; end if;
  select total_cents into v_total from public.treatment_plan_versions where plan_id = pl.id and number = pl.version;
  if pl.status = 'cancelled' or coalesce(v_total, 0) = 0 then raise exception 'nao_encontrado'; end if;
  insert into public.charges (clinic_id, patient_id, plan_id, description, total_cents, created_by)
  values (pl.clinic_id, pl.patient_id, pl.id, 'Plano de tratamento', v_total, auth.uid()) returning id into v_id;
  perform public.schedule_charge(v_id, v_total, p_installments, p_first_due);
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Cobrança avulsa ou de consulta sem plano
-- ---------------------------------------------------------------------------
create or replace function public.create_charge(
  p_patient uuid, p_appointment uuid, p_description text, p_total bigint, p_installments int, p_first_due date
)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare v_clinic uuid; a public.appointments; v_id uuid;
begin
  select clinic_id into v_clinic from public.patients where id = p_patient;
  if v_clinic is null or not public.can_receive(v_clinic) then raise exception 'not_allowed'; end if;
  if coalesce(trim(p_description), '') = '' then raise exception 'campos_obrigatorios'; end if;
  if p_total is null or p_total not between 1 and 100000000 then raise exception 'valor_invalido'; end if;
  if p_appointment is not null then
    select * into a from public.appointments
      where id = p_appointment and clinic_id = v_clinic and patient_id = p_patient for update;
    if not found then raise exception 'nao_encontrado'; end if;
    if a.plan_item_id is not null then raise exception 'consulta_do_plano'; end if;
    if exists (select 1 from public.charges where appointment_id = a.id) then raise exception 'consulta_ja_cobrada'; end if;
  end if;
  insert into public.charges (clinic_id, patient_id, appointment_id, description, total_cents, created_by)
  values (v_clinic, p_patient, p_appointment, left(trim(p_description), 160), p_total, auth.uid()) returning id into v_id;
  perform public.schedule_charge(v_id, p_total, p_installments, p_first_due);
  return v_id;
end;
$$;

-- Dividir de novo o que falta (recepção também) ou mudar o valor combinado (só dono e administrador, com motivo).
-- p_total nulo: não muda o valor.
create or replace function public.update_charge(
  p_charge uuid, p_total bigint, p_installments int, p_first_due date, p_reason text
)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare c public.charges;
begin
  select * into c from public.charges where id = p_charge for update;
  if not found or not public.can_receive(c.clinic_id) then raise exception 'not_allowed'; end if;
  if p_total is null then
    if c.needs_review then raise exception 'cobranca_em_revisao'; end if;
  else
    if not public.can_manage_finance(c.clinic_id) then raise exception 'not_allowed'; end if;
    if p_total < 0 or p_total > greatest(100000000, c.total_cents) then raise exception 'valor_invalido'; end if;
    if p_total <> c.total_cents or c.needs_review then
      if coalesce(trim(p_reason), '') = '' then raise exception 'motivo_do_valor'; end if;
      insert into public.charge_changes (clinic_id, charge_id, old_total_cents, new_total_cents, reason, created_by)
      values (c.clinic_id, c.id, c.total_cents, p_total, left(trim(p_reason), 300), auth.uid());
    end if;
  end if;
  perform public.schedule_charge(c.id, coalesce(p_total, c.total_cents), p_installments, p_first_due);
end;
$$;

-- Quanto somam as etapas concluídas do último aceite, com o desconto proporcional.
-- Serve de sugestão ao revisar a cobrança de um plano encerrado.
create or replace function public.charge_done_cents(p_charge uuid)
returns bigint
language plpgsql stable security definer set search_path = ''
as $$
declare c public.charges;
begin
  select * into c from public.charges where id = p_charge;
  if not found or not public.can_manage_finance(c.clinic_id) then raise exception 'not_allowed'; end if;
  return (
    select round(v.total_cents * coalesce(sum((x ->> 'price_cents')::bigint) filter (where i.completed_at is not null), 0)
                 / nullif(sum((x ->> 'price_cents')::bigint), 0))::bigint
    from public.treatment_plans p
    join public.treatment_plan_versions v on v.plan_id = p.id and v.number = p.version
    cross join jsonb_array_elements(v.items) x
    left join public.treatment_plan_items i on i.id = (x ->> 'id')::uuid
    where p.id = c.plan_id
    group by v.id
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Recebimentos
-- ---------------------------------------------------------------------------
create or replace function public.register_payment(
  p_charge uuid, p_kind text, p_amount bigint, p_paid_on date, p_method text, p_notes text
)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare c public.charges; v_paid bigint; v_id uuid;
begin
  -- Trava a cobrança: dois registros ao mesmo tempo não passam do que falta.
  select * into c from public.charges where id = p_charge for update;
  if not found or not public.can_receive(c.clinic_id) then raise exception 'not_allowed'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'valor_invalido'; end if;
  if p_paid_on is null or p_paid_on < date '2000-01-01' then raise exception 'data_invalida'; end if;
  if p_paid_on > public.clinic_today(c.clinic_id) then raise exception 'pagamento_futuro'; end if;
  if p_method is null or p_method not in ('pix', 'credit', 'debit', 'cash', 'transfer', 'boleto') then
    raise exception 'forma_invalida';
  end if;
  v_paid := public.charge_paid(c.id);
  if p_kind = 'payment' then
    if p_amount > c.total_cents - v_paid then raise exception 'pagamento_maior'; end if;
  elsif p_kind = 'refund' then
    if not public.can_manage_finance(c.clinic_id) then raise exception 'not_allowed'; end if;
    if c.needs_review then raise exception 'cobranca_em_revisao'; end if;
    if p_amount > v_paid - c.total_cents then raise exception 'devolucao_maior'; end if;
  else
    raise exception 'valor_invalido';
  end if;
  insert into public.charge_payments (clinic_id, charge_id, kind, amount_cents, paid_on, method, notes, created_by)
  values (c.clinic_id, c.id, p_kind, p_amount, p_paid_on, p_method, nullif(left(trim(p_notes), 300), ''), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

-- Registro feito por engano: sai das contas e continua guardado, com o motivo.
create or replace function public.void_payment(p_payment uuid, p_reason text)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare p public.charge_payments; v_charge uuid; v_paid bigint;
begin
  select charge_id into v_charge from public.charge_payments where id = p_payment;
  perform 1 from public.charges where id = v_charge for update;
  select * into p from public.charge_payments where id = p_payment for update;
  if not found or not public.can_manage_finance(p.clinic_id) then raise exception 'not_allowed'; end if;
  if p.voided_at is not null then raise exception 'recebimento_ja_estornado'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'campos_obrigatorios'; end if;
  v_paid := public.charge_paid(p.charge_id);
  -- O consultório não pode ter devolvido mais do que recebeu.
  if p.kind = 'payment' and v_paid < p.amount_cents then raise exception 'estorne_a_devolucao'; end if;
  update public.charge_payments
     set voided_at = now(), void_reason = left(trim(p_reason), 300), voided_by = auth.uid()
   where id = p.id;
  return p.charge_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Situação do paciente, para a equipe toda: totais por cobrança, sem recebimentos nem procedimentos do plano.
-- ---------------------------------------------------------------------------
create or replace function public.patient_charges(p_patient uuid)
returns table (
  id uuid, plan_id uuid, description text, created_at timestamptz, total_cents bigint, paid_cents bigint,
  open_cents bigint, credit_cents bigint, overdue_cents bigint, next_due_on date, needs_review boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_clinic_member((select p.clinic_id from public.patients p where p.id = p_patient)) then
    raise exception 'not_allowed';
  end if;
  return query
  select b.id, b.plan_id, b.description, b.created_at, b.total_cents, b.paid_cents, b.open_cents, b.credit_cents,
         b.overdue_cents, b.next_due_on, b.needs_review
  from public.charge_balances b where b.patient_id = p_patient order by b.created_at desc;
end;
$$;

-- ---------------------------------------------------------------------------
-- Resumo do mês: só dono(a) e administrador(a)
-- ---------------------------------------------------------------------------
create or replace function public.finance_month(p_clinic uuid, p_month date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_from date := date_trunc('month', p_month)::date;
  v_to date := (date_trunc('month', p_month) + interval '1 month')::date;
  v_today date := public.clinic_today(p_clinic);
begin
  if not public.can_manage_finance(p_clinic) then raise exception 'not_allowed'; end if;
  return jsonb_build_object(
    'received', (
      select coalesce(jsonb_agg(jsonb_build_object('key', q.method, 'cents', q.cents) order by q.cents desc, q.method), '[]'::jsonb)
      from (
        select method, sum(case when kind = 'refund' then -amount_cents else amount_cents end) as cents
        from public.charge_payments
        where clinic_id = p_clinic and voided_at is null and paid_on >= v_from and paid_on < v_to group by method
      ) q),
    'spent', (
      select coalesce(jsonb_agg(jsonb_build_object('key', q.category, 'cents', q.cents) order by q.cents desc, q.category), '[]'::jsonb)
      from (
        select category, sum(amount_cents) as cents from public.expenses
        where clinic_id = p_clinic and paid_on >= v_from and paid_on < v_to group by category
      ) q),
    -- Vence neste mês e ainda não foi pago.
    'to_receive', (
      select coalesce(sum(b.open_cents), 0) from public.installment_balances b
      join public.charges c on c.id = b.charge_id and not c.needs_review
      where b.clinic_id = p_clinic and b.due_on >= v_from and b.due_on < v_to),
    'to_pay', (
      select coalesce(sum(amount_cents), 0) from public.expenses
      where clinic_id = p_clinic and paid_on is null and due_on >= v_from and due_on < v_to),
    -- Atrasos de hoje, de qualquer mês.
    'overdue', (select coalesce(sum(overdue_cents), 0) from public.charge_balances where clinic_id = p_clinic),
    'overdue_expenses', (
      select coalesce(sum(amount_cents), 0) from public.expenses
      where clinic_id = p_clinic and paid_on is null and due_on < v_today)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Paciente com recebimentos dos últimos 5 anos não é excluído: os registros sustentam as contas do consultório.
-- ---------------------------------------------------------------------------
create or replace function public.protect_patient_payments()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Encerramento do consultório inteiro (delete_clinic) segue permitido ao dono.
  if exists (select 1 from public.clinics where id = old.clinic_id) and exists (
    select 1 from public.charge_payments x join public.charges c on c.id = x.charge_id
    where c.patient_id = old.id and x.voided_at is null and x.paid_on > current_date - interval '5 years'
  ) then
    raise exception 'paciente_com_pagamentos';
  end if;
  return old;
end;
$$;
revoke all on function public.protect_patient_payments() from public, anon, authenticated;
create trigger patients_protect_payments before delete on public.patients
  for each row execute function public.protect_patient_payments();

revoke all on function public.accept_plan_with_terms(uuid, uuid, text, date, int, date) from public, anon;
revoke all on function public.uncharged_plans(uuid) from public, anon;
revoke all on function public.charge_plan(uuid, int, date) from public, anon;
revoke all on function public.create_charge(uuid, uuid, text, bigint, int, date) from public, anon;
revoke all on function public.update_charge(uuid, bigint, int, date, text) from public, anon;
revoke all on function public.charge_done_cents(uuid) from public, anon;
revoke all on function public.register_payment(uuid, text, bigint, date, text, text) from public, anon;
revoke all on function public.void_payment(uuid, text) from public, anon;
revoke all on function public.patient_charges(uuid) from public, anon;
revoke all on function public.finance_month(uuid, date) from public, anon;
grant execute on function public.accept_plan_with_terms(uuid, uuid, text, date, int, date) to authenticated;
grant execute on function public.uncharged_plans(uuid) to authenticated;
grant execute on function public.charge_plan(uuid, int, date) to authenticated;
grant execute on function public.create_charge(uuid, uuid, text, bigint, int, date) to authenticated;
grant execute on function public.update_charge(uuid, bigint, int, date, text) to authenticated;
grant execute on function public.charge_done_cents(uuid) to authenticated;
grant execute on function public.register_payment(uuid, text, bigint, date, text, text) to authenticated;
grant execute on function public.void_payment(uuid, text) to authenticated;
grant execute on function public.patient_charges(uuid) to authenticated;
grant execute on function public.finance_month(uuid, date) to authenticated;

-- Avisa a API do Supabase que há tabelas, visões e funções novas.
notify pgrst, 'reload schema';
