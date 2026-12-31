import { DownloadLink } from "@/components/ui";
import { canViewClinical } from "@/lib/clinical-access";
import { imageParts } from "@/lib/export-images";
import type { requireClinic } from "@/lib/session";

/** Botões da cópia completa do consultório: os dados e, para quem vê o prontuário, as imagens. */
export async function ExportButtons({ ctx }: { ctx: Awaited<ReturnType<typeof requireClinic>> }) {
  const parts = (await canViewClinical(ctx)) ? await imageParts(ctx.supabase, ctx.active.clinicId) : [];
  return (
    <>
      <DownloadLink href="/app/configuracoes/exportar">
        Baixar todos os dados
      </DownloadLink>
      <ImageButtons count={parts.length} />
    </>
  );
}

export function ImageButtons({ count, patientId }: { count: number; patientId?: string }) {
  return Array.from({ length: count }, (_, i) => {
    const query = new URLSearchParams({ ...(patientId ? { paciente: patientId } : {}), parte: String(i + 1) });
    return (
      <DownloadLink key={i} href={`/app/exportar/imagens?${query}`}>
        {count > 1 ? `Baixar imagens (parte ${i + 1} de ${count})` : "Baixar imagens e exames"}
      </DownloadLink>
    );
  });
}
