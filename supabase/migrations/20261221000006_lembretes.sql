-- Agenda do Dente: controle de lembretes de consulta.

alter table public.appointments
  add column reminder_status text check (reminder_status in (
    'sent', 'delivered', 'read', 'failed', 'confirmed_by_patient', 'reschedule_requested'
  )),
  add column reminder_channel text check (reminder_channel in ('manual', 'whatsapp_api')),
  add column reminder_sent_at timestamptz,
  add column reminder_error text,
  add column whatsapp_message_id text;

create index appointments_whatsapp_msg_idx on public.appointments(whatsapp_message_id)
  where whatsapp_message_id is not null;

alter table public.clinics
  add column auto_reminders boolean not null default false,
  add column reminder_hours_before int not null default 24 check (reminder_hours_before in (2, 12, 24, 48));
grant update (auto_reminders, reminder_hours_before) on public.clinics to authenticated;
