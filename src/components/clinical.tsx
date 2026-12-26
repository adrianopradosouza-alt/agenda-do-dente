import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Select } from "@/components/ui";
import type { OwnDentist } from "@/lib/clinical-access";
import { isManager, type MemberRole } from "@/lib/roles";

export function Textarea({ label, hint, ...props }: ComponentProps<"textarea"> & { label: string; hint?: string }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <textarea
        rows={3}
        {...props}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
      />
      {hint ? <span className="text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

/** Em nome de qual cadastro de dentista registrar (quase sempre há um só). */
export function DentistPicker({ dentists }: { dentists: OwnDentist[] }) {
  if (dentists.length === 1) return <input type="hidden" name="dentist_id" value={dentists[0].id} />;
  return (
    <Select label="Registrar como" name="dentist_id" defaultValue={dentists[0]?.id}>
      {dentists.map((d) => (
        <option key={d.id} value={d.id}>
          {d.full_name} (CRO-{d.cro_uf} {d.cro})
        </option>
      ))}
    </Select>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{children}</div>;
}

/** Explica o que falta para o usuário poder registrar e emitir. */
export function WriteBlocked({
  reason,
  role,
  linked,
}: {
  reason: "sem_vinculo" | "sem_cro";
  role: MemberRole;
  linked: OwnDentist[];
}) {
  const manager = isManager(role);
  const href = reason === "sem_cro" && linked[0] ? `/app/dentistas/${linked[0].id}` : "/app/dentistas";
  return (
    <Notice>
      {reason === "sem_vinculo"
        ? "Só dentistas registram no prontuário e emitem documentos. Se você é dentista, seu login precisa estar ligado ao seu cadastro em Dentistas, no campo “Login no sistema”."
        : "Falta o número do CRO no seu cadastro de dentista. Ele é obrigatório no prontuário, nas receitas e nos atestados."}{" "}
      {manager ? (
        <Link href={href} className="font-semibold underline">
          {reason === "sem_cro" ? "Preencher o CRO" : "Abrir Dentistas"}
        </Link>
      ) : (
        "Peça ao dono(a) ou administrador(a) do consultório para ajustar."
      )}
    </Notice>
  );
}
