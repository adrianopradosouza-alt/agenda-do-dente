import { Field } from "@/components/ui";
import { formatPhone } from "@/lib/agenda";

export type Patient = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  birth_date: string | null;
  notes: string | null;
  archived_at: string | null;
};

export function PatientFields({ patient, compact = false }: { patient?: Patient; compact?: boolean }) {
  return (
    <>
      <Field label="Nome completo" name="full_name" defaultValue={patient?.full_name ?? ""} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Celular / WhatsApp"
          name="phone"
          type="tel"
          placeholder="(11) 99999-9999"
          defaultValue={formatPhone(patient?.phone)}
        />
        {compact ? null : (
          <Field label="Data de nascimento" name="birth_date" type="date" defaultValue={patient?.birth_date ?? ""} />
        )}
      </div>
      {compact ? null : (
        <>
          <Field label="E-mail" name="email" type="email" defaultValue={patient?.email ?? ""} />
          <label className="block space-y-1">
            <span className="text-sm font-medium text-slate-700">Observações</span>
            <textarea
              name="notes"
              rows={3}
              defaultValue={patient?.notes ?? ""}
              placeholder="Ex.: alergias, preferências de horário, convênio"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </label>
        </>
      )}
    </>
  );
}
