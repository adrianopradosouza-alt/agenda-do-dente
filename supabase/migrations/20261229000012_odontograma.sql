-- Agenda do Dente: odontograma.
--
-- As marcações ficam dentro do próprio registro do prontuário. Assim valem para elas as mesmas regras:
-- só o dentista escreve, nada é editado nem apagado, e a correção é um novo registro.
-- O estado atual da boca é calculado a partir do histórico, nunca gravado à parte.
--
-- Cada marcação: {"tooth": 36, "points": ["O","M"], "treatment": "restoration", "status": "done"}
--   tooth:  numeração FDI (11 a 48 permanentes, 51 a 85 decíduos)
--   points: V vestibular, L lingual/palatina, M mesial, D distal, O oclusal/incisal, R raiz; vazio = dente inteiro
--   status: done = tratado, todo = a tratar, existing = já existia, cleared = retirado do plano
--
-- Pode ser rodado mais de uma vez sem problema.

create or replace function public.valid_tooth_marks(p_marks jsonb)
returns boolean
language plpgsql immutable set search_path = ''
as $$
declare
  m jsonb;
  v_point jsonb;
begin
  if jsonb_typeof(p_marks) is distinct from 'array' or jsonb_array_length(p_marks) > 300 then return false; end if;
  for m in select * from jsonb_array_elements(p_marks) loop
    if jsonb_typeof(m) is distinct from 'object'
       or jsonb_typeof(m -> 'tooth') is distinct from 'number'
       or (m ->> 'tooth') !~ '^([1-4][1-8]|[5-8][1-5])$'
       or coalesce(m ->> 'treatment', '') not in
          ('restoration', 'sealant', 'veneer', 'crown', 'root_canal', 'scaling', 'implant', 'extraction', 'other')
       or coalesce(m ->> 'status', '') not in ('done', 'todo', 'existing', 'cleared')
       or jsonb_typeof(m -> 'points') is distinct from 'array'
       or jsonb_array_length(m -> 'points') > 6 then
      return false;
    end if;
    for v_point in select * from jsonb_array_elements(m -> 'points') loop
      if v_point not in ('"V"'::jsonb, '"L"'::jsonb, '"M"'::jsonb, '"D"'::jsonb, '"O"'::jsonb, '"R"'::jsonb) then
        return false;
      end if;
    end loop;
  end loop;
  return true;
end;
$$;

alter table public.clinical_entries add column if not exists teeth jsonb not null default '[]'::jsonb;
alter table public.clinical_entries drop constraint if exists clinical_entries_teeth_check;
alter table public.clinical_entries add constraint clinical_entries_teeth_check check (public.valid_tooth_marks(teeth));

-- Avisa a API do Supabase que há uma coluna nova.
notify pgrst, 'reload schema';
