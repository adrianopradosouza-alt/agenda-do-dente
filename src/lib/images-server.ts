import { fetchAll } from "@/lib/export";
import { EXAMS_BUCKET, type GalleryImage, type ImageRow, type StorageUsage } from "@/lib/images";
import type { requireClinic } from "@/lib/session";

type Supabase = Awaited<ReturnType<typeof requireClinic>>["supabase"];

/** Tabela que ainda não existe: o SQL das imagens não foi rodado. */
const MISSING_TABLE = ["PGRST205", "42P01"];
/** Validade do endereço das miniaturas. O arquivo inteiro usa um endereço novo a cada abertura. */
const THUMB_SECONDS = 60 * 60;

/** Imagens do paciente, da mais nova à mais antiga, ou null se o SQL das imagens ainda não foi rodado. */
export async function getImages(supabase: Supabase, patientId: string): Promise<ImageRow[] | null> {
  try {
    return await fetchAll<ImageRow>((from, to) =>
      supabase
        .from("clinical_images")
        .select("id, kind, taken_on, teeth, notes, path, thumb_path, mime, bytes, dentist_id, dentist_name, dentist_cro, voided_at, void_reason, created_at")
        .eq("patient_id", patientId)
        .order("taken_on", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
  } catch (error) {
    if (MISSING_TABLE.includes((error as { code?: string })?.code ?? "")) return null;
    throw error;
  }
}

/** Espaço já ocupado pelo consultório, ou null se o SQL dos limites ainda não foi rodado. */
export async function getStorageUsage(supabase: Supabase, clinicId: string): Promise<StorageUsage | null> {
  const { data } = await supabase.rpc("exam_storage_usage", { p_clinic: clinicId }).maybeSingle<StorageUsage>();
  return data;
}

/** Prepara as imagens para a galeria. "own" são os cadastros de dentista de quem está logado. */
export async function toGallery(supabase: Supabase, patientId: string, rows: ImageRow[], own: string[]): Promise<GalleryImage[]> {
  const paths = rows.flatMap((r) => r.thumb_path ?? []);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await supabase.storage.from(EXAMS_BUCKET).createSignedUrls(paths, THUMB_SECONDS);
    for (const d of data ?? []) if (d.path && d.signedUrl) signed.set(d.path, d.signedUrl);
  }
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    taken_on: r.taken_on,
    teeth: r.teeth,
    notes: r.notes,
    dentist_id: r.dentist_id,
    dentist_name: r.dentist_name,
    dentist_cro: r.dentist_cro,
    voided_at: r.voided_at,
    void_reason: r.void_reason,
    pdf: r.mime === "application/pdf",
    thumb: (r.thumb_path && signed.get(r.thumb_path)) || null,
    href: `/app/pacientes/${patientId}/imagens/${r.id}`,
    canVoid: !r.voided_at && r.dentist_id !== null && own.includes(r.dentist_id),
  }));
}
