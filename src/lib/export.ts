import { NextResponse } from "next/server";

/** Colunas do prontuário nas exportações. */
export const ANAMNESIS_COLUMNS =
  "patient_id, dentist_name, dentist_cro, chief_complaint, allergies, medications, conditions, notes, created_at";
const ENTRY_COLUMNS =
  "id, patient_id, dentist_name, dentist_cro, kind, entry_date, tooth, procedure, description, amends_id, amend_reason, created_at";
/** Com o odontograma, quando o SQL dele já foi rodado. */
export const entryColumns = (odontogram: boolean) => (odontogram ? `${ENTRY_COLUMNS}, teeth` : ENTRY_COLUMNS);
export const DOCUMENT_COLUMNS =
  "patient_id, dentist_name, dentist_cro, kind, content, snapshot, cancelled_at, cancel_reason, created_at";

/** Planos de tratamento, com etapas, versões aceitas e sessões. */
export const PLAN_COLUMNS =
  "id, patient_id, dentist_name, dentist_cro, status, version, discount_cents, notes, cancel_reason, created_at, " +
  "etapas:treatment_plan_items(id, position, name, tooth, points, sessions, sessions_done, price_cents, completed_at, removed_at, " +
  "sessoes:treatment_plan_sessions(done_on, finished, voided_at)), " +
  "aceites:treatment_plan_versions(number, accepted_on, accepted_by, total_cents, items, notes)";

/** Imagens e exames: só os dados. Os arquivos saem em "Baixar imagens e exames", com o começo do id no nome. */
export const IMAGE_COLUMNS =
  "id, patient_id, dentist_name, dentist_cro, kind, taken_on, teeth, notes, mime, bytes, voided_at, void_reason, created_at";

/** Cobranças, com parcelas, recebimentos e mudanças de valor. */
export const CHARGE_COLUMNS =
  "id, patient_id, plan_id, appointment_id, description, total_cents, needs_review, created_at, " +
  "parcelas:charge_installments(number, due_on, amount_cents), " +
  "recebimentos:charge_payments(kind, amount_cents, paid_on, method, notes, voided_at, void_reason), " +
  "mudancas:charge_changes(old_total_cents, new_total_cents, reason, created_at)";

/** Resposta de download em JSON (portabilidade, LGPD art. 18, V). */
export function jsonDownload(filename: string, data: unknown) {
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
}

export function slug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 40) || "dados";
}

/** Tabela que ainda não existe (SQL não rodado) vira lista vazia, para a exportação não falhar. */
export async function ifExists<T>(rows: Promise<T[]>): Promise<T[]> {
  return rows.catch((error) => {
    if (["PGRST205", "42P01"].includes(error?.code)) return [];
    throw error;
  });
}

/** Lê todas as linhas, de 1000 em 1000 (o Supabase limita cada consulta a 1000). */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const size = 1000;
  const all: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw error;
    all.push(...(data ?? []));
    if (!data || data.length < size) return all;
  }
}
