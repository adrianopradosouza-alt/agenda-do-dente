import { Field, Select } from "@/components/ui";
import { DENTIST_COLORS, type Dentist } from "@/lib/agenda";
import { UFS } from "@/lib/clinical";

type Member = { user_id: string; full_name: string };

export function DentistFields({ dentist, members }: { dentist?: Dentist; members: Member[] }) {
  return (
    <>
      <Field label="Nome" name="full_name" defaultValue={dentist?.full_name ?? ""} placeholder="Ex.: Dra. Ana Souza" required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Duração padrão da consulta" name="slot_minutes" defaultValue={String(dentist?.slot_minutes ?? 30)}>
          {[10, 15, 20, 30, 45, 60].map((m) => (
            <option key={m} value={m}>
              {m} minutos
            </option>
          ))}
        </Select>
        <Field
          label="Número do CRO"
          name="cro"
          inputMode="numeric"
          defaultValue={dentist?.cro ?? ""}
          hint="Obrigatório para usar o prontuário e emitir receitas e atestados."
        />
        <Select label="Estado do CRO" name="cro_uf" defaultValue={dentist?.cro_uf ?? ""}>
          <option value="">Escolha</option>
          {UFS.map((uf) => (
            <option key={uf} value={uf}>
              {uf}
            </option>
          ))}
        </Select>
        <Select label="Login no sistema (opcional)" name="user_id" defaultValue={dentist?.user_id ?? ""}>
          <option value="">Sem login</option>
          {members.map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {m.full_name}
            </option>
          ))}
        </Select>
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">Cor na agenda</legend>
        <div className="flex flex-wrap gap-3">
          {DENTIST_COLORS.map((c, i) => (
            <label key={c} className="cursor-pointer">
              <input
                type="radio"
                name="color"
                value={c}
                defaultChecked={dentist ? dentist.color === c : i === 0}
                className="peer sr-only"
              />
              <span
                className="block h-8 w-8 rounded-full ring-offset-2 peer-checked:ring-2 peer-checked:ring-slate-900 peer-focus-visible:ring-2"
                style={{ background: c }}
                aria-label={c}
              />
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
