import { Card } from "@/components/ui";
import { ROLE_LABELS } from "@/lib/roles";
import { requireClinic } from "@/lib/session";

export default async function PainelPage() {
  const { active } = await requireClinic();
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-slate-500">{ROLE_LABELS[active.role]}</p>
        <h1 className="text-2xl font-bold">{active.clinicName}</h1>
      </div>
      <Card>
        <h2 className="mb-2 font-semibold">Agenda</h2>
        <p className="text-sm text-slate-600">
          A agenda de consultas chega no próximo passo. Por enquanto você já pode convidar sua equipe
          na aba Equipe.
        </p>
      </Card>
    </div>
  );
}
