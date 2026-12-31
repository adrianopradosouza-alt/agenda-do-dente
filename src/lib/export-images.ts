import { fetchAll, ifExists, slug } from "@/lib/export";
import { EXAMS_BUCKET, IMAGE_KINDS, type ImageKind } from "@/lib/images";
import type { requireClinic } from "@/lib/session";
import type { ZipFile } from "@/lib/zip";

type Supabase = Awaited<ReturnType<typeof requireClinic>>["supabase"];
type Row = {
  id: string;
  patient_id: string;
  kind: ImageKind;
  taken_on: string;
  path: string;
  bytes: number;
  voided_at: string | null;
  created_at: string;
  patients: { full_name: string } | null;
};

/** Cada parte cabe com folga no tempo que o servidor tem para enviar o arquivo. */
const PART_BYTES = 150 * 1024 * 1024;

/** Imagens do consultório, ou de um paciente só, divididas em partes para baixar. */
export async function imageParts(supabase: Supabase, clinicId: string, patientId?: string): Promise<Row[][]> {
  const rows = await ifExists(
    fetchAll<Row>((from, to) => {
      const query = supabase
        .from("clinical_images")
        .select("id, patient_id, kind, taken_on, path, bytes, voided_at, created_at, patients(full_name)")
        .eq("clinic_id", clinicId);
      return (patientId ? query.eq("patient_id", patientId) : query)
        .order("created_at")
        .order("id")
        .range(from, to)
        .overrideTypes<Row[], { merge: false }>();
    }),
  );
  const parts: Row[][] = [];
  let size = 0;
  for (const row of rows) {
    if (parts.length === 0 || size + row.bytes > PART_BYTES) {
      parts.push([]);
      size = 0;
    }
    parts[parts.length - 1].push(row);
    size += row.bytes;
  }
  return parts;
}

/** Uma pasta por paciente. O código no fim do nome é o começo do "id" que aparece no arquivo de dados (JSON). */
function fileName(row: Row): string {
  const folder = `${slug(row.patients?.full_name ?? "")}-${row.patient_id.slice(0, 8)}`;
  const removed = row.voided_at ? "-retirada" : "";
  return `${folder}/${row.taken_on}-${slug(IMAGE_KINDS[row.kind])}-${row.id.slice(0, 8)}${removed}.${row.path.split(".").pop()}`;
}

/** Lê os arquivos um a um. O que falhar vai para uma lista dentro do próprio ZIP, para ninguém achar que está completo. */
export async function* imageFiles(supabase: Supabase, rows: Row[]): AsyncGenerator<ZipFile> {
  const missing: string[] = [];
  for (const row of rows) {
    const { data, error } = await supabase.storage.from(EXAMS_BUCKET).download(row.path);
    if (error || !data) missing.push(fileName(row));
    else yield { name: fileName(row), date: new Date(row.created_at), data: new Uint8Array(await data.arrayBuffer()) };
  }
  if (missing.length) {
    console.error("[exportação] imagens não lidas:", missing.length);
    const text = `Estes arquivos não puderam ser lidos. Baixe de novo:\r\n\r\n${missing.join("\r\n")}\r\n`;
    yield { name: "ARQUIVOS-QUE-FALTARAM.txt", date: new Date(), data: new TextEncoder().encode(text) };
  }
}
