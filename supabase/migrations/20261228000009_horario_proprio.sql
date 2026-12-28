-- Agenda do Dente: cada dentista com login ligado ao cadastro define o próprio
-- horário de atendimento. Dono e administrador continuam alterando o de todos
-- (política working_hours_write). O restante do cadastro segue só com eles.

create policy working_hours_own on public.working_hours for all to authenticated
  using (
    public.is_clinic_member(clinic_id)
    and exists (
      select 1 from public.dentists d
      where d.id = working_hours.dentist_id
        and d.clinic_id = working_hours.clinic_id
        and d.user_id = (select auth.uid())
    )
  )
  with check (
    public.is_clinic_member(clinic_id)
    and exists (
      select 1 from public.dentists d
      where d.id = working_hours.dentist_id
        and d.clinic_id = working_hours.clinic_id
        and d.user_id = (select auth.uid())
    )
  );
