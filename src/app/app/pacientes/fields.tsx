import { Field, Select } from "@/components/ui";
import { formatPhone } from "@/lib/agenda";
import { formatCpf } from "@/lib/clinical";

export type Patient = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  birth_date: string | null;
  notes: string | null;
  cpf: string | null;
  sex: "F" | "M" | null;
  address: string | null;
  guardian_name: string | null;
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="CPF" name="cpf" inputMode="numeric" placeholder="000.000.000-00" defaultValue={formatCpf(patient?.cpf)} />
            <Select label="Sexo" name="sex" defaultValue={patient?.sex ?? ""}>
              <option value="">Não informado</option>
              <option value="F">Feminino</option>
              <option value="M">Masculino</option>
            </Select>
          </div>
          <Field label="E-mail" name="email" type="email" defaultValue={patient?.email ?? ""} />
          <Field label="Endereço" name="address" defaultValue={patient?.address ?? ""} hint="Aparece nas receitas." />
          <Field
            label="Responsável legal"
            name="guardian_name"
            defaultValue={patient?.guardian_name ?? ""}
            hint="Só para menores de idade ou quem precisa de representante."
          />
          <label className="block space-y-1">
            <span className="text-sm font-medium text-slate-700">Observações</span>
            <textarea
              name="notes"
              rows={3}
              defaultValue={patient?.notes ?? ""}
              placeholder="Ex.: preferências de horário, convênio"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
            />
            <span className="block text-xs text-slate-500">
              Toda a equipe vê este campo. Alergias e outras informações de saúde vão na anamnese, que só os dentistas e o dono(a) veem.
            </span>
          </label>
        </>
      )}
    </>
  );
}
