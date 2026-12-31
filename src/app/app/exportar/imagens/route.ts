import { NextResponse, type NextRequest } from "next/server";
import { canViewClinical } from "@/lib/clinical-access";
import { slug } from "@/lib/export";
import { imageFiles, imageParts } from "@/lib/export-images";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { zipStream } from "@/lib/zip";

/** Baixa as imagens e exames em ZIP: do consultório inteiro, ou de um paciente com ?paciente=. Vem em partes (?parte=1). */
export async function GET(req: NextRequest) {
  const ctx = await requireClinic({ allowSuspended: true });
  const { supabase, active } = ctx;
  const patientId = req.nextUrl.searchParams.get("paciente") ?? undefined;
  if (patientId && !/^[0-9a-f-]{36}$/i.test(patientId)) return new NextResponse("Paciente não encontrado", { status: 404 });
  // Com a conta suspensa, só a cópia completa, pedida por quem administra o consultório.
  const allowed = patientId ? active.access.ok : isManager(active.role);
  if (!allowed || !(await canViewClinical(ctx))) return new NextResponse("Sem permissão", { status: 403 });

  const parts = await imageParts(supabase, active.clinicId, patientId);
  const part = Number(req.nextUrl.searchParams.get("parte") ?? 1);
  const rows = parts[part - 1];
  if (!rows) return new NextResponse("Nenhuma imagem para baixar", { status: 404 });

  await supabase.rpc("log_event", {
    p_clinic: active.clinicId,
    p_action: "export",
    p_entity: patientId ? "medical_record" : "clinical_images",
    p_entity_id: patientId ?? null,
  });
  const name = patientId ? `imagens-${slug(rows[0].patients?.full_name ?? "")}` : `imagens-${slug(active.clinicName)}`;
  const suffix = parts.length > 1 ? `-parte-${part}-de-${parts.length}` : "";
  return new NextResponse(zipStream(imageFiles(supabase, rows)), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${name}${suffix}.zip"`,
      "cache-control": "no-store",
    },
  });
}
