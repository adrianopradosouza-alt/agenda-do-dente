-- Teste da área financeira (rodar num banco de teste novo, depois das migrações).
-- A = dona e dentista, B = recepção, C = outro consultório, D = admin que não é dentista, E = dentista.
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(p uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'email', p_email)::text, false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.expect_error(p_sql text, p_code text, p_label text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like '%' || p_code || '%' then raise exception 'FALHOU: % (erro inesperado: %)', p_label, sqlerrm; end if;
    raise notice 'OK %', p_label; return;
  end;
  raise exception 'FALHOU: % deveria dar erro', p_label;
end $$;
create or replace function pg_temp.expect_count(p_sql text, p_n int, p_label text) returns void language plpgsql as $$
declare n int; begin execute p_sql into n;
  if n <> p_n then raise exception 'FALHOU: % (esperado %, veio %)', p_label, p_n, n; end if;
  raise notice 'OK %', p_label; end $$;

\set a '00000000-0000-0000-0000-00000000000a'
\set b '00000000-0000-0000-0000-00000000000b'
\set c '00000000-0000-0000-0000-00000000000c'
\set d '00000000-0000-0000-0000-00000000000d'

\set e '00000000-0000-0000-0000-00000000000e'

select pg_temp.as_user(:'c', 'outro@x.com');
select public.create_clinic('Fin 2', 'Dr. Carlos') as c2 \gset
insert into patients (clinic_id, full_name) values (:'c2', 'De outro') returning id as px \gset
select public.create_charge(:'px', null, 'Avaliação', 10000, 1, current_date) as cx \gset
insert into expenses (clinic_id, description, category, amount_cents, due_on) values (:'c2', 'Aluguel', 'rent', 100, current_date);
reset role;

select pg_temp.as_user(:'a', 'dono@x.com');
select public.create_clinic('Fin 1', 'Dra. Ana') as c1 \gset
delete from holidays;
insert into dentists (clinic_id, full_name, user_id, cro, cro_uf) values (:'c1', 'Dra. Ana', :'a', '12345', 'SP') returning id as d1 \gset
insert into patients (clinic_id, full_name) values (:'c1', 'Maria') returning id as p1 \gset
insert into patients (clinic_id, full_name) values (:'c1', 'Pedro') returning id as p2 \gset
insert into patients (clinic_id, full_name) values (:'c1', 'Sem conta') returning id as p3 \gset
select id as canal from clinic_procedures where name = 'Canal' \gset
select id as limp from clinic_procedures where name = 'Limpeza' \gset
select public.clinic_today(:'c1') as hoje \gset
reset role;
insert into clinic_members (clinic_id, user_id, role, full_name, email) values
  (:'c1', :'b', 'reception', 'Bia', 'recep@x.com'), (:'c1', :'d', 'admin', 'Davi', 'admin@x.com'),
  (:'c1', :'e', 'dentist', 'Edu', 'dentista@x.com');

-- Aceite do plano vira cobrança parcelada: 900 + 150 - 50 = 1.000 em 3 vezes
select pg_temp.as_user(:'a', 'dono@x.com');
select public.save_treatment_plan(null, :'p1', :'d1', jsonb_build_array(
  jsonb_build_object('procedure_id', :'canal', 'tooth', 36, 'sessions', 1, 'price_cents', 90000),
  jsonb_build_object('procedure_id', :'limp', 'sessions', 1, 'price_cents', 15000)), 5000, null) as plano \gset
select pg_temp.expect_count('select count(*) from charges', 0, 'plano sem aceite não gera cobrança');
select pg_temp.expect_error(format('select public.accept_plan_with_terms(%L,%L,%L,%L,0,%L)', :'plano', :'d1', 'Maria', :'hoje', :'hoje'), 'parcelas_invalidas', 'zero parcelas recusado');
select pg_temp.expect_count('select count(*) from treatment_plan_versions', 0, 'parcelas inválidas desfazem o aceite inteiro');
select public.accept_plan_with_terms(:'plano', :'d1', 'Maria', :'hoje', 3, date '2026-01-31');
select id as ch from charges \gset
select pg_temp.expect_count('select total_cents::int from charges', 100000, 'aceite cria a cobrança com o total do plano');
select pg_temp.expect_count($q$select count(*) from charge_installments where (number, due_on, amount_cents) in ((1,'2026-01-31',33334),(2,'2026-02-28',33333),(3,'2026-03-31',33333))$q$, 3, 'parcelas mensais, com centavos na primeira e fim de mês certo');
select pg_temp.expect_count('select overdue_cents::int from charge_balances', 100000, 'parcelas vencidas contam como atraso');
select pg_temp.expect_error('update charges set total_cents = 1', 'permission denied', 'cobrança não é alterada fora das funções');
select pg_temp.expect_error('insert into charge_payments (clinic_id,charge_id,amount_cents,paid_on,method) select clinic_id,id,1,current_date,$$pix$$ from charges', 'permission denied', 'recebimento não é gravado fora das funções');
select pg_temp.expect_error(format('select public.schedule_charge(%L,1,1,current_date)', :'ch'), 'permission denied', 'função interna não é chamada de fora');
reset role;

-- Recepção: recebe e parcela, mas não muda valor, não estorna e não vê despesas nem resumo
select pg_temp.as_user(:'b', 'recep@x.com');
select pg_temp.expect_count('select (select count(*) from charges)+(select count(*) from charge_installments)', 4, 'recepção vê cobrança e parcelas');
select pg_temp.expect_count('select count(*) from treatment_plan_versions', 0, 'recepção continua sem ver o plano');
select format('select public.register_payment(%L,%%L,%%L,%%L,%%L,null)', :'ch') as paga \gset
select pg_temp.expect_error(format(:'paga', 'payment', 100001, :'hoje', 'pix'), 'pagamento_maior', 'não recebe mais do que falta');
select pg_temp.expect_error(format(:'paga', 'payment', 0, :'hoje', 'pix'), 'valor_invalido', 'recebimento zero recusado');
select pg_temp.expect_error(format(:'paga', 'payment', 100, (:'hoje'::date + 1)::text, 'pix'), 'pagamento_futuro', 'recebimento no futuro recusado');
select pg_temp.expect_error(format(:'paga', 'payment', 100, :'hoje', 'fiado'), 'forma_invalida', 'forma desconhecida recusada');
select pg_temp.expect_error(format(:'paga', 'refund', 100, :'hoje', 'pix'), 'not_allowed', 'recepção não registra devolução');
select public.register_payment(:'ch', 'payment', 40000, :'hoje', 'pix', ' ') as pg1 \gset
select pg_temp.expect_count('select count(*) from installment_balances where (number, open_cents) in ((1,0),(2,26667),(3,33333))', 3, 'recebimento abate as parcelas na ordem');
select pg_temp.expect_count('select open_cents::int from charge_balances', 60000, 'saldo a pagar');
select pg_temp.expect_error(format('select public.void_payment(%L,%L)', :'pg1', 'x'), 'not_allowed', 'recepção não estorna');
select pg_temp.expect_error(format('select public.update_charge(%L,50000,1,current_date,%L)', :'ch', 'desconto'), 'not_allowed', 'recepção não muda o valor');
select public.update_charge(:'ch', null, 2, :'hoje'::date + 10, null);
select pg_temp.expect_count('select count(*) from charge_installments where amount_cents in (33334, 6666, 30000)', 4, 'recepção divide de novo só o que falta');
select pg_temp.expect_count('select (sum(amount_cents))::int from charge_installments', 100000, 'parcelas somam o total');
select pg_temp.expect_count('select overdue_cents::int from charge_balances', 0, 'renegociado não está mais em atraso');
select pg_temp.expect_count('select count(*) from expenses', 0, 'recepção não vê despesas');
select pg_temp.expect_error(format($q$insert into expenses (clinic_id,description,category,amount_cents,due_on) values (%L,'x','rent',1,current_date)$q$, :'c1'), 'row-level security', 'recepção não lança despesa');
select pg_temp.expect_error(format('select public.finance_month(%L, current_date)', :'c1'), 'not_allowed', 'recepção não vê o resumo do mês');
select pg_temp.expect_error(format('select public.charge_done_cents(%L)', :'ch'), 'not_allowed', 'recepção não vê o valor do que foi feito');
-- Consulta sem plano
insert into appointments (clinic_id, dentist_id, patient_id, created_by, no_plan_reason, starts_at, ends_at)
  values (:'c1', :'d1', :'p2', auth.uid(), 'urgency', now(), now() + interval '30 min') returning id as a1 \gset
select public.create_charge(:'p2', :'a1', 'Urgência', 15000, 1, :'hoje') as ch2 \gset
select pg_temp.expect_error(format('select public.create_charge(%L,%L,%L,15000,1,current_date)', :'p2', :'a1', 'Urgência'), 'consulta_ja_cobrada', 'consulta não é cobrada duas vezes');
select pg_temp.expect_error(format('select public.create_charge(%L,%L,%L,15000,1,current_date)', :'p1', :'a1', 'Urgência'), 'nao_encontrado', 'consulta de outro paciente recusada');
select pg_temp.expect_error(format('select public.create_charge(%L,null,%L,1,1,current_date)', :'px', 'x'), 'not_allowed', 'não cobra paciente de outro consultório');
select pg_temp.expect_error(format('select public.register_payment(%L,%L,1,current_date,%L,null)', :'cx', 'payment', 'pix'), 'not_allowed', 'não recebe de outro consultório');
insert into appointments (clinic_id, dentist_id, patient_id, created_by, plan_item_id, starts_at, ends_at)
  select :'c1', :'d1', :'p1', auth.uid(), id, now() - interval '1 day', now() - interval '1 day' + interval '30 min' from plan_steps(:'p1') where label like 'Canal%' returning id as a2 \gset
select pg_temp.expect_error(format('select public.create_charge(%L,%L,%L,15000,1,current_date)', :'p1', :'a2', 'Canal'), 'consulta_do_plano', 'consulta do plano não gera outra cobrança');
reset role;

-- Dentista: só a situação do paciente
select pg_temp.as_user(:'e', 'dentista@x.com');
select pg_temp.expect_count('select (select count(*) from charges)+(select count(*) from charge_payments)+(select count(*) from charge_installments)+(select count(*) from charge_balances)+(select count(*) from expenses)', 0, 'dentista não lê cobranças, recebimentos nem despesas');
select pg_temp.expect_count(format('select open_cents::int from patient_charges(%L)', :'p1'), 60000, 'dentista vê a situação do paciente');
select pg_temp.expect_error(format(:'paga', 'payment', 100, :'hoje', 'pix'), 'not_allowed', 'dentista não registra recebimento');
select pg_temp.expect_error(format('select * from uncharged_plans(%L)', :'p1'), 'not_allowed', 'dentista não gera cobrança de plano antigo');
select pg_temp.expect_error(format('select public.finance_month(%L, current_date)', :'c1'), 'not_allowed', 'dentista não vê o resumo');
reset role;
select pg_temp.as_user(:'c', 'outro@x.com');
select pg_temp.expect_count(format('select count(*) from charge_balances where clinic_id = %L', :'c1'), 0, 'outro consultório não vê nada');
select pg_temp.expect_error(format('select * from patient_charges(%L)', :'p1'), 'not_allowed', 'outro consultório não vê a situação');
reset role;

-- Plano alterado e aceito de novo: 1.000 -> 1.300, com 400 já pagos
select pg_temp.as_user(:'a', 'dono@x.com');
select jsonb_agg(jsonb_build_object('id', id, 'procedure_id', procedure_id, 'tooth', tooth, 'points', points, 'sessions', sessions,
  'price_cents', case when name = 'Canal' then 120000 else price_cents end) order by position) as itens from treatment_plan_items \gset
select public.save_treatment_plan(:'plano', :'p1', :'d1', :'itens', 5000, null);
select pg_temp.expect_count(format('select total_cents::int from charges where id = %L', :'ch'), 100000, 'antes do novo aceite a cobrança não muda');
select public.accept_treatment_plan(:'plano', :'d1', 'Maria', :'hoje');
select pg_temp.expect_count(format('select count(*) from charge_balances where id = %L and total_cents = 130000 and paid_cents = 40000 and open_cents = 90000', :'ch'), 1, 'novo aceite ajusta o total e mantém o que foi pago');
select pg_temp.expect_count(format('select count(*) from installment_balances where charge_id = %L and open_cents = 45000', :'ch'), 2, 'o que falta mantém a quantidade de parcelas');
select pg_temp.expect_count(format('select count(*) from charge_changes where charge_id = %L and old_total_cents = 100000 and new_total_cents = 130000', :'ch'), 1, 'mudança de valor fica no histórico');
-- Novo aceite abaixo do que foi pago: sobra crédito
select public.save_treatment_plan(:'plano', :'p1', :'d1', jsonb_set(:'itens', '{0,price_cents}', '20000'), 5000, null);
select public.accept_plan_with_terms(:'plano', :'d1', 'Maria', :'hoje', 1, :'hoje');
select pg_temp.expect_count(format('select credit_cents::int from charge_balances where id = %L and open_cents = 0', :'ch'), 10000, 'valor menor que o pago vira crédito');
select pg_temp.expect_error(format(:'paga', 'refund', 10001, :'hoje', 'pix'), 'devolucao_maior', 'não devolve mais que o crédito');
select public.register_payment(:'ch', 'refund', 10000, :'hoje', 'pix', null) as dev \gset
select pg_temp.expect_count(format('select (credit_cents + open_cents)::int from charge_balances where id = %L', :'ch'), 0, 'devolução zera o crédito');
select pg_temp.expect_error(format('select public.void_payment(%L,%L)', :'pg1', 'x'), 'estorne_a_devolucao', 'não estorna deixando devolução sem recebimento');
select public.void_payment(:'dev', 'não devolvido');
select pg_temp.expect_error(format('select public.void_payment(%L,%L)', :'dev', 'x'), 'recebimento_ja_estornado', 'não estorna duas vezes');
-- Volta a 1.300, conclui o canal e encerra o plano: a cobrança espera revisão
select public.save_treatment_plan(:'plano', :'p1', :'d1', :'itens', 5000, null);
select public.accept_plan_with_terms(:'plano', :'d1', 'Maria', :'hoje', 1, :'hoje'::date - 1);
select pg_temp.expect_count(format('select overdue_cents::int from charge_balances where id = %L', :'ch'), 90000, 'atraso depois do novo aceite');
select public.conclude_appointment(:'a2', jsonb_build_array(jsonb_build_object('id', (select id from treatment_plan_items where name = 'Canal'), 'finished', true)), 'ok', null, null);
select public.cancel_treatment_plan(:'plano', :'d1', 'Mudou de cidade');
select pg_temp.expect_count(format('select count(*) from charge_balances where id = %L and needs_review and total_cents = 130000 and overdue_cents = 0', :'ch'), 1, 'plano encerrado: cobrança a revisar, sem contar atraso');
select pg_temp.expect_count(format('select public.charge_done_cents(%L)::int', :'ch'), 115556, 'sugestão: etapas concluídas com desconto proporcional');
select pg_temp.expect_error(format('select public.update_charge(%L,null,1,current_date,null)', :'ch'), 'cobranca_em_revisao', 'não parcela antes da revisão');
reset role;
select pg_temp.as_user(:'d', 'admin@x.com');
select pg_temp.expect_error(format('select public.update_charge(%L,115556,1,current_date,%L)', :'ch', ' '), 'motivo_do_valor', 'mudar o valor exige motivo');
select public.update_charge(:'ch', 115556, 2, :'hoje', 'Só o canal foi feito');
select pg_temp.expect_count(format('select count(*) from charge_balances where id = %L and not needs_review and open_cents = 75556', :'ch'), 1, 'administrador revisa a cobrança');

-- Despesas e resumo do mês
insert into expenses (clinic_id, description, category, amount_cents, due_on, paid_on) values
  (:'c1', 'Aluguel', 'rent', 30000, :'hoje', :'hoje'), (:'c1', 'Resina', 'materials', 5000, :'hoje', null),
  (:'c1', 'Laboratório', 'lab', 7000, :'hoje'::date - 60, null);
select pg_temp.expect_error($q$update expenses set clinic_id = gen_random_uuid()$q$, 'permission denied', 'despesa não muda de consultório');
select public.register_payment(:'ch2', 'payment', 5000, :'hoje', 'cash', null) as pg2 \gset
select public.finance_month(:'c1', :'hoje') as mes \gset
select pg_temp.expect_count(format($q$select sum((x->>'cents')::int)::int from jsonb_array_elements(%L::jsonb->'received') x$q$, :'mes'), 45000, 'resumo: entrou');
select pg_temp.expect_count(format($q$select sum((x->>'cents')::int)::int from jsonb_array_elements(%L::jsonb->'spent') x$q$, :'mes'), 30000, 'resumo: saiu só o que foi pago');
select pg_temp.expect_count(format($q$select (%L::jsonb->>'to_pay')::int$q$, :'mes'), 5000, 'resumo: a pagar no mês');
select pg_temp.expect_count(format($q$select (%L::jsonb->>'overdue_expenses')::int$q$, :'mes'), 7000, 'resumo: despesas vencidas');
select pg_temp.expect_error(format('select public.finance_month(%L, current_date)', :'c2'), 'not_allowed', 'resumo de outro consultório recusado');
select public.void_payment(:'pg2', 'engano');
select pg_temp.expect_count(format('select open_cents::int from charge_balances where id = %L', :'ch2'), 15000, 'estorno devolve o saldo');
select public.update_charge(:'ch2', 0, null, null, 'Cortesia');
select pg_temp.expect_count(format('select count(*) from charge_installments where charge_id = %L', :'ch2'), 0, 'valor zero cancela a cobrança');

-- Exclusão de paciente e encerramento da conta
select pg_temp.expect_error(format('delete from patients where id = %L', :'p1'), 'paciente_com_pagamentos', 'paciente com recebimentos não é excluído');
select pg_temp.expect_count(format('with x as (delete from patients where id = %L returning 1) select count(*) from x', :'p2'), 1, 'paciente só com recebimento estornado pode ser excluído');
select pg_temp.expect_count($q$select count(*) from audit_log where entity in ('charge_payments') and action = 'insert'$q$, 3, 'recebimentos ficam no registro de atividades');
reset role;

-- Plano aceito antes da área financeira: a cobrança é criada à mão
delete from charge_payments where charge_id = :'ch';
delete from charges where id = :'ch';
update treatment_plans set status = 'accepted' where id = :'plano';
select pg_temp.as_user(:'b', 'recep@x.com');
select pg_temp.expect_count(format('select total_cents::int from uncharged_plans(%L)', :'p1'), 130000, 'plano antigo aparece sem cobrança, só com o total');
select public.charge_plan(:'plano', 2, :'hoje');
select pg_temp.expect_error(format('select public.charge_plan(%L,1,current_date)', :'plano'), 'plano_ja_cobrado', 'plano não é cobrado duas vezes');
reset role;
select pg_temp.as_user(:'a', 'dono@x.com');
select public.delete_clinic(:'c1', 'Fin 1');
reset role;
select pg_temp.expect_count(format('select ((select count(*) from charges where clinic_id = %L) + (select count(*) from expenses where clinic_id = %L))::int', :'c1', :'c1'), 0, 'encerrar a conta apaga o financeiro');
select 'TODOS OS TESTES DO FINANCEIRO PASSARAM' as resultado;
