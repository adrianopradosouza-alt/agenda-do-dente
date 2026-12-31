-- Agenda do Dente: dois ajustes achados no teste geral.
--
-- 1. Pedido online aprovado: antes, bastava o telefone ser igual para a consulta cair no cadastro existente.
--    Como famílias usam o mesmo celular, a consulta do filho entrava na ficha da mãe. Agora o primeiro nome
--    também precisa ser igual; senão, é criado um cadastro novo. O "+55" na frente do número não atrapalha mais.
-- 2. O teste grátis conta 14 dias pela data de Brasília. À noite, pela data do servidor, dava 15.

create or replace function public.booking_approve(p_request uuid, p_room uuid default null)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r public.booking_requests;
  v_patient uuid;
  v_appt uuid;
begin
  select * into r from public.booking_requests where id = p_request for update;
  if r.id is null or not public.is_clinic_member(r.clinic_id) then raise exception 'not_allowed'; end if;
  if r.status <> 'pending' then raise exception 'pedido_ja_decidido'; end if;

  -- Reaproveita o cadastro com o mesmo telefone e o mesmo primeiro nome (sem acentos nem maiúsculas).
  -- Se houver mais de um, vale o de nome completo igual e, depois, o mais antigo.
  select q.id into v_patient
  from (
    select p.id, p.created_at,
           regexp_replace(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), '^55(\d{10,11})$', '\1') as phone,
           translate(lower(trim(p.full_name)), 'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
                                               'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn') as name
    from public.patients p
    where p.clinic_id = r.clinic_id and p.archived_at is null
  ) q
  cross join (
    select regexp_replace(r.phone, '^55(\d{10,11})$', '\1') as phone,
           translate(lower(trim(r.full_name)), 'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
                                               'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn') as name
  ) x
  where q.phone = x.phone and split_part(q.name, ' ', 1) = split_part(x.name, ' ', 1)
  order by (q.name = x.name) desc, q.created_at
  limit 1;
  if v_patient is null then
    insert into public.patients (clinic_id, full_name, phone, email)
    values (r.clinic_id, r.full_name, r.phone, r.email)
    returning id into v_patient;
  end if;

  insert into public.appointments (clinic_id, dentist_id, room_id, patient_id, starts_at, ends_at, status, notes, created_by)
  values (r.clinic_id, r.dentist_id, p_room, v_patient, r.starts_at, r.ends_at, 'scheduled',
          concat_ws(E'\n', 'Agendado pelo paciente (online).', r.notes), auth.uid())
  returning id into v_appt;

  update public.booking_requests
  set status = 'approved', appointment_id = v_appt, decided_by = auth.uid(), decided_at = now()
  where id = r.id;
  return v_appt;
end;
$$;
revoke execute on function public.booking_approve(uuid, uuid) from public, anon;
grant execute on function public.booking_approve(uuid, uuid) to authenticated;

alter table public.clinics
  alter column trial_ends_on set default ((now() at time zone 'America/Sao_Paulo')::date + 14);

notify pgrst, 'reload schema';
