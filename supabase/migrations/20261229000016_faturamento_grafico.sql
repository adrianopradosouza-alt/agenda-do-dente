-- Agenda do Dente: divisão do faturamento de um período por procedimento, dentista e forma de pagamento, para o gráfico do resumo.
--
-- Faturamento é o que foi recebido no período, na mesma conta do "Entrou" do resumo (já sem estornos e devoluções).
-- O pagamento de um plano é repartido entre as etapas, na proporção do valor de cada uma,
-- pela versão do plano que valia quando o pagamento foi registrado. Mudar o plano depois não altera o que já passou.
-- Só cria uma função: não muda nenhum dado.

do $$
begin
  if to_regclass('public.charge_payments') is null then
    raise exception 'Rode antes o arquivo 20261229000015_financeiro.sql.';
  end if;
end $$;

create or replace function public.finance_breakdown(p_clinic uuid, p_from date, p_to date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
-- As duas datas contam no período.
begin
  if not public.can_manage_finance(p_clinic) then raise exception 'not_allowed'; end if;
  return (
    with paid as (
      select x.id, x.created_at, x.method, c.plan_id, c.appointment_id, trim(c.description) as description,
             (case when x.kind = 'refund' then -x.amount_cents else x.amount_cents end)::numeric as cents
      from public.charge_payments x
      join public.charges c on c.id = x.charge_id
      where x.clinic_id = p_clinic and x.voided_at is null and x.paid_on between p_from and p_to
    ),
    parts as (
      select paid.id, paid.cents, paid.description, paid.appointment_id, s.name, s.dentist_id,
             s.price / nullif(sum(s.price) over (partition by paid.id), 0) as share
      from paid
      left join lateral (
        select x ->> 'name' as name, (x ->> 'price_cents')::numeric as price, coalesce(i.dentist_id, p.dentist_id) as dentist_id
        from (
          select v.items from public.treatment_plan_versions v
          where v.plan_id = paid.plan_id
          order by (v.created_at <= paid.created_at) desc,
                   case when v.created_at <= paid.created_at then v.number end desc, v.number
          limit 1
        ) ver
        cross join jsonb_array_elements(ver.items) x
        join public.treatment_plans p on p.id = paid.plan_id
        left join public.treatment_plan_items i on i.id = (x ->> 'id')::uuid
        where (x ->> 'price_cents')::numeric > 0
      ) s on true
    ),
    lines as (
      select parts.cents * coalesce(parts.share, 1) as cents,
             coalesce(trim(parts.name), parts.description) as procedure,
             coalesce(d.id::text, '') as dentist_key, d.full_name as dentist
      from parts
      left join public.appointments a on a.id = parts.appointment_id
      left join public.dentists d on d.id = coalesce(parts.dentist_id, a.dentist_id)
    )
    select jsonb_build_object(
      'procedure', (
        select coalesce(jsonb_agg(jsonb_build_object('label', q.label, 'cents', q.cents) order by q.cents desc, q.label), '[]'::jsonb)
        from (select min(procedure) as label, sum(cents) as cents from lines group by lower(procedure)) q),
      'dentist', (
        -- Sem nome: cobrança avulsa, que não tem consulta nem plano.
        select coalesce(jsonb_agg(jsonb_build_object('label', q.label, 'cents', q.cents) order by q.cents desc, q.label), '[]'::jsonb)
        from (select min(dentist) as label, sum(cents) as cents from lines group by dentist_key) q),
      'method', (
        select coalesce(jsonb_agg(jsonb_build_object('label', q.method, 'cents', q.cents) order by q.cents desc, q.method), '[]'::jsonb)
        from (select method, sum(cents) as cents from paid group by method) q)
    )
  );
end;
$$;
revoke all on function public.finance_breakdown(uuid, date, date) from public, anon;
grant execute on function public.finance_breakdown(uuid, date, date) to authenticated;

notify pgrst, 'reload schema';
