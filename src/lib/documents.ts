import { DOCUMENT_KINDS, type ClinicalDocument } from "@/lib/clinical";
import { fetchAll } from "@/lib/export";
import type { Plan, PlanVersion } from "@/lib/plans";
import type { requireClinic } from "@/lib/session";
import { dateInTz } from "@/lib/time";

type Supabase = Awaited<ReturnType<typeof requireClinic>>["supabase"];

export type DocumentRow = Pick<ClinicalDocument, "id" | "kind" | "created_at" | "cancelled_at" | "dentist_name">;
type PlanRow = Pick<Plan, "id" | "status" | "version" | "dentist_name" | "created_at" | "edited_at"> & {
  treatment_plan_versions: Pick<PlanVersion, "id" | "number" | "accepted_on" | "dentist_name" | "created_at">[];
};

/** Um documento do paciente, de qualquer tipo, pronto para listar. "at" desempata os do mesmo dia. */
export type IssuedDocument = {
  id: string;
  title: string;
  date: string;
  at: string;
  dentist: string;
  href: string;
  badge: { text: string; tone: "red" | "amber" | "slate" } | null;
};

/** Tabela que ainda não existe: o SQL do plano de tratamento não foi rodado. */
const MISSING_TABLE = ["PGRST205", "42P01"];

/**
 * Todos os documentos do paciente, do mais novo ao mais antigo: receitas, atestados, declarações e
 * planos de tratamento (cada versão aceita e a que aguarda aceite). Só para quem pode ver o prontuário.
 * "clinical" são só as receitas, os atestados e as declarações, como estão no banco.
 */
export async function getIssuedDocuments(
  supabase: Supabase,
  patientId: string,
  tz: string,
): Promise<{ all: IssuedDocument[]; clinical: DocumentRow[] }> {
  const [clinical, plans] = await Promise.all([
    fetchAll<DocumentRow>((from, to) =>
      supabase
        .from("clinical_documents")
        .select("id, kind, created_at, cancelled_at, dentist_name")
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    fetchAll<PlanRow>((from, to) =>
      supabase
        .from("treatment_plans")
        .select(
          "id, status, version, dentist_name, created_at, edited_at, treatment_plan_versions(id, number, accepted_on, dentist_name, created_at)",
        )
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ).catch((error) => {
      if (MISSING_TABLE.includes(error?.code)) return [];
      throw error;
    }),
  ]);

  const day = (at: string) => dateInTz(new Date(at), tz);
  const all: IssuedDocument[] = clinical.map((d) => ({
    id: d.id,
    title: DOCUMENT_KINDS[d.kind],
    date: day(d.created_at),
    at: d.created_at,
    dentist: d.dentist_name,
    href: `/app/documentos/${d.id}`,
    badge: d.cancelled_at ? { text: "Cancelado", tone: "red" } : null,
  }));
  for (const plan of plans) {
    const href = `/app/pacientes/${patientId}/planos/${plan.id}/imprimir`;
    if (plan.status === "draft") {
      all.push({
        id: plan.id,
        title: "Plano de tratamento",
        date: day(plan.edited_at),
        at: plan.edited_at,
        dentist: plan.dentist_name,
        href,
        badge: { text: "Aguardando aceite", tone: "amber" },
      });
    }
    for (const v of plan.treatment_plan_versions) {
      all.push({
        id: v.id,
        title: "Plano de tratamento aceito",
        date: v.accepted_on,
        at: v.created_at,
        dentist: v.dentist_name,
        href: `${href}?versao=${v.number}`,
        badge:
          v.number < plan.version
            ? { text: "Substituído", tone: "slate" }
            : plan.status === "cancelled"
              ? { text: "Encerrado", tone: "slate" }
              : null,
      });
    }
  }
  all.sort((a, b) => b.date.localeCompare(a.date) || Date.parse(b.at) - Date.parse(a.at));
  return { all, clinical };
}
