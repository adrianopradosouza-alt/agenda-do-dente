import { NextResponse, type NextRequest } from "next/server";
import { EXAMS_BUCKET, IMAGE_KINDS, type ImageKind } from "@/lib/images";
import { slug } from "@/lib/export";
import { requireClinic } from "@/lib/session";

/**
 * Abre (ou baixa, com ?baixar=1) o arquivo de uma imagem. O endereço liberado pelo Supabase vale 1 minuto,
 * então copiar o link não dá acesso a quem não pode ver o prontuário.
 */
export async function GET(req: NextRequest, route: RouteContext<"/app/pacientes/[id]/imagens/[imagem]">) {
  const { id, imagem } = await route.params;
  const { supabase, active } = await requireClinic();
  const { data: image } = await supabase
    .from("clinical_images")
    .select("path, kind, taken_on, patients(full_name)")
    .eq("id", imagem)
    .eq("patient_id", id)
    .eq("clinic_id", active.clinicId)
    .maybeSingle();
  if (!image) return new NextResponse("Imagem não encontrada", { status: 404 });

  const name = (image.patients as unknown as { full_name: string } | null)?.full_name ?? "";
  const download = req.nextUrl.searchParams.has("baixar")
    ? `${slug(name)}-${slug(IMAGE_KINDS[image.kind as ImageKind])}-${image.taken_on}.${image.path.split(".").pop()}`
    : undefined;
  const { data, error } = await supabase.storage.from(EXAMS_BUCKET).createSignedUrl(image.path, 60, { download });
  if (error || !data) return new NextResponse("Não foi possível abrir o arquivo", { status: 502 });
  if (download) {
    await supabase.rpc("log_event", { p_clinic: active.clinicId, p_action: "export", p_entity: "medical_record", p_entity_id: id });
  }
  return NextResponse.redirect(data.signedUrl, { headers: { "cache-control": "no-store" } });
}
