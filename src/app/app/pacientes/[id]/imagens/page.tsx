import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WriteBlocked } from "@/components/clinical";
import { Gallery } from "@/components/images/gallery";
import { ImageUploader } from "@/components/images/uploader";
import { Alert, Card, Skeleton } from "@/components/ui";
import { requireClinical } from "@/lib/clinical-access";
import { sp } from "@/lib/form";
import { STORAGE_WARN, sizeText, type StorageUsage } from "@/lib/images";
import { getImages, getStorageUsage, toGallery } from "@/lib/images-server";
import { messageFor } from "@/lib/messages";
import { todayInTz } from "@/lib/time";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OK: Record<string, string> = {
  imagens: "Imagens salvas na ficha.",
  retirada: "Imagem retirada da galeria. Ela continua guardada, com o motivo, no fim desta página.",
};

export const metadata = { title: "Imagens e exames · Agenda do Dente" };

export default function ImagensPage(props: PageProps<"/app/pacientes/[id]/imagens">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Images {...props} />
    </Suspense>
  );
}

async function Images({ params, searchParams }: PageProps<"/app/pacientes/[id]/imagens">) {
  const { id } = await params;
  const query = await searchParams;
  if (!UUID.test(id)) notFound();
  const { supabase, active, dentists, linked, blocked } = await requireClinical(id);
  const [{ data: patient }, rows, space] = await Promise.all([
    supabase.from("patients").select("full_name").eq("id", id).eq("clinic_id", active.clinicId).maybeSingle(),
    getImages(supabase, id),
    getStorageUsage(supabase, active.clinicId),
  ]);
  if (!patient || !rows) notFound();
  await supabase.rpc("log_event", {
    p_clinic: active.clinicId,
    p_action: "view",
    p_entity: "medical_record",
    p_entity_id: id,
  });
  const images = await toGallery(supabase, id, rows, blocked ? [] : dentists.map((d) => d.id));
  const current = images.filter((i) => !i.voided_at);
  const voided = images.filter((i) => i.voided_at);
  const ok = OK[sp(query.ok) ?? ""];
  const erro = messageFor(sp(query.erro));
  const full = space !== null && space.used >= space.max;

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/app/pacientes/${id}/prontuario`} className="text-sm text-brand hover:underline">
          ‹ Ficha do paciente
        </Link>
        <h1 className="mt-1 text-2xl font-bold">Imagens e exames de {patient.full_name}</h1>
        <p className="text-sm text-slate-600">Só os dentistas e o dono(a) do consultório veem esta página.</p>
      </div>
      {erro ? <Alert>{erro}</Alert> : null}
      {ok ? <Alert kind="success">{ok}</Alert> : null}
      {space ? <Space {...space} /> : null}
      {blocked ? (
        <WriteBlocked reason={blocked} role={active.role} linked={linked} />
      ) : full ? null : (
        <Card>
          <h2 id="adicionar" className="mb-4 scroll-mt-6 font-semibold">
            Adicionar imagens
          </h2>
          <ImageUploader
            key={images.length}
            clinicId={active.clinicId}
            patientId={id}
            patientName={patient.full_name}
            dentists={dentists}
            today={todayInTz(active.timezone)}
          />
        </Card>
      )}
      <Card>
        <h2 className="mb-4 font-semibold">Galeria{current.length ? ` (${current.length})` : ""}</h2>
        <Gallery images={current} patientId={id} filters />
      </Card>
      {voided.length ? (
        <details className="rounded-xl border border-slate-200 bg-white p-6">
          <summary className="cursor-pointer text-sm font-medium text-slate-600">Imagens retiradas ({voided.length})</summary>
          <div className="mt-4">
            <Gallery images={voided} patientId={id} />
          </div>
        </details>
      ) : null}
    </div>
  );
}

/** Espaço das imagens do consultório: discreto no dia a dia, em destaque quando está acabando. */
function Space({ used, max }: StorageUsage) {
  const share = used / max;
  if (share >= 1) {
    return (
      <Alert>
        O espaço de imagens do consultório está cheio ({sizeText(max)}). As imagens guardadas continuam abrindo normalmente, mas não dá
        para enviar novas. Fale com o suporte do Agenda do Dente para aumentar o espaço.
      </Alert>
    );
  }
  if (share >= STORAGE_WARN) {
    return (
      <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        O espaço de imagens do consultório está acabando: {sizeText(used)} de {sizeText(max)} usados ({Math.floor(share * 100)}%). Quando
        encher, não será possível enviar imagens novas. As guardadas continuam abrindo.
      </div>
    );
  }
  return (
    <p className="text-xs text-slate-500">
      Espaço de imagens do consultório: {sizeText(used)} de {sizeText(max)}.
    </p>
  );
}
