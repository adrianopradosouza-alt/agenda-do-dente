import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Card, Skeleton } from "@/components/ui";
import { sp } from "@/lib/form";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { dateInTz, formatDateBR, timeInTz } from "@/lib/time";

const ACTIONS: Record<string, string> = {
  insert: "criou",
  update: "alterou",
  delete: "excluiu",
  view: "abriu",
  export: "exportou os dados de",
};
const ENTITIES: Record<string, string> = {
  patients: "ficha de paciente",
  appointments: "consulta",
  dentists: "dentista",
  clinic_members: "membro da equipe",
  clinics: "consultório",
  holidays: "feriado",
  holiday_unlocks: "desbloqueio de feriado",
  rooms: "sala",
  clinic_procedures: "procedimento da tabela de valores",
  treatment_plans: "plano de tratamento",
  charges: "cobrança",
  charge_payments: "recebimento",
  expenses: "despesa",
  medical_record: "prontuário",
  clinical_anamneses: "anamnese",
  clinical_entries: "registro no prontuário",
  clinical_documents: "receita ou atestado",
  clinical_images: "imagem ou exame",
};
const FIELDS: Record<string, string> = {
  full_name: "nome",
  phone: "telefone",
  email: "e-mail",
  birth_date: "nascimento",
  notes: "observações",
  archived_at: "arquivamento",
  starts_at: "horário",
  ends_at: "término",
  status: "situação",
  procedure: "procedimento",
  dentist_id: "dentista",
  room_id: "sala",
  plan_item_id: "etapa do plano",
  no_plan_reason: "motivo sem plano",
  no_plan_note: "motivo sem plano",
  conclusion_entry_id: "conclusão",
  price_cents: "valor",
  treatment: "odontograma",
  edited_at: "etapas e valores",
  discount_cents: "desconto",
  version: "aceite do paciente",
  role: "papel",
  name: "nome",
  logo_path: "logo",
  brand_color: "cor",
  reminder_template: "lembrete",
  procedures: "procedimentos",
  address: "endereço",
  timezone: "fuso",
  color: "cor",
  slot_minutes: "duração padrão",
  active: "ativo",
  user_id: "login",
  cpf: "CPF",
  sex: "sexo",
  guardian_name: "responsável",
  cro: "CRO",
  cro_uf: "estado do CRO",
  day: "data",
  yearly: "repetição",
  cancelled_at: "cancelamento",
  plan_status: "situação do plano",
  trial_ends_on: "fim do teste",
  paid_until: "vencimento",
  cancel_reason: "motivo do cancelamento",
  total_cents: "valor combinado",
  needs_review: "revisão do valor",
  amount_cents: "valor",
  due_on: "vencimento",
  paid_on: "pagamento",
  category: "categoria",
  description: "descrição",
  voided_at: "estorno",
  void_reason: "motivo do estorno",
  voided_by: "quem estornou",
};

/** Ficha e prontuário são registrados com o id do paciente. */
function isPatientRef(e: Entry): boolean {
  return e.entity === "patients" || e.entity === "medical_record";
}

type Entry = {
  id: number;
  user_email: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  details: { campos?: string[] };
  created_at: string;
};

export default function AtividadesPage({ searchParams }: PageProps<"/app/configuracoes/atividades">) {
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Link href="/app/configuracoes" className="text-sm text-brand hover:underline">
          ‹ Configurações
        </Link>
        <h1 className="text-2xl font-bold">Registro de atividades</h1>
        <p className="text-sm text-slate-600">
          Quem criou, alterou, excluiu, abriu ou exportou dados. Mostra só os nomes dos campos
          alterados, nunca o conteúdo.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Log searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Log({ searchParams }: { searchParams: PageProps<"/app/configuracoes/atividades">["searchParams"] }) {
  const params = await searchParams;
  const { supabase, active } = await requireClinic();
  if (!isManager(active.role)) redirect("/app");
  const registro = sp(params.registro);
  const uuid = /^[0-9a-f-]{36}$/i;

  let q = supabase
    .from("audit_log")
    .select("id, user_email, action, entity, entity_id, details, created_at")
    .eq("clinic_id", active.clinicId)
    .order("created_at", { ascending: false })
    .limit(300);
  if (registro && uuid.test(registro)) q = q.eq("entity_id", registro);
  const { data } = await q;
  const entries = (data ?? []) as Entry[];

  // Nomes dos pacientes citados (os excluídos aparecem sem nome).
  const patientIds = [...new Set(entries.filter((e) => isPatientRef(e) && e.entity_id).map((e) => e.entity_id!))];
  const { data: names } = patientIds.length
    ? await supabase.from("patients").select("id, full_name").in("id", patientIds.slice(0, 300))
    : { data: [] };
  const nameOf = new Map((names ?? []).map((n) => [n.id, n.full_name]));
  const tz = active.timezone;

  return (
    <Card className="p-0">
      {registro ? (
        <div className="border-b border-slate-100 px-6 py-3 text-sm">
          Filtrando por um registro.{" "}
          <Link href="/app/configuracoes/atividades" className="text-brand hover:underline">
            Ver tudo
          </Link>
        </div>
      ) : null}
      {entries.length === 0 ? (
        <p className="px-6 py-8 text-center text-sm text-slate-500">Nenhuma atividade registrada ainda.</p>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {entries.map((e) => {
            const d = new Date(e.created_at);
            const patientName = isPatientRef(e) && e.entity_id ? nameOf.get(e.entity_id) : null;
            const fields = (e.details?.campos ?? []).map((f) => FIELDS[f] ?? f);
            return (
              <li key={e.id} className="flex flex-wrap gap-x-3 px-6 py-2.5">
                <span className="w-32 shrink-0 text-slate-500">
                  {formatDateBR(dateInTz(d, tz))} {timeInTz(d, tz)}
                </span>
                <span className="flex-1">
                  <strong>{e.user_email ?? "sistema"}</strong> {ACTIONS[e.action] ?? e.action} {ENTITIES[e.entity] ?? e.entity}
                  {patientName ? (
                    <>
                      {" "}
                      <Link href={`/app/pacientes/${e.entity_id}`} className="text-brand hover:underline">
                        {patientName}
                      </Link>
                    </>
                  ) : null}
                  {e.entity === "appointments" && e.action !== "delete" ? (
                    <>
                      {" "}
                      <Link href={`/app/consultas/${e.entity_id}`} className="text-brand hover:underline">
                        (ver)
                      </Link>
                    </>
                  ) : null}
                  {fields.length ? <span className="text-slate-500"> · {fields.join(", ")}</span> : null}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
