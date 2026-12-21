import { NextResponse, type NextRequest } from "next/server";
import { whatsappLink } from "@/lib/agenda";
import { reminderText } from "@/lib/reminders";
import { requireClinic } from "@/lib/session";

/** Marca o lembrete como enviado e abre o WhatsApp com a mensagem pronta. */
export async function GET(request: NextRequest, ctx: RouteContext<"/app/lembretes/enviar/[id]">) {
  const { id } = await ctx.params;
  const { supabase, active } = await requireClinic();
  const [{ data: a }, { data: clinic }] = await Promise.all([
    supabase
      .from("appointments")
      .select("starts_at, patients(full_name, phone), dentists(full_name)")
      .eq("id", id)
      .eq("clinic_id", active.clinicId)
      .maybeSingle(),
    supabase.from("clinics").select("address, reminder_template").eq("id", active.clinicId).single(),
  ]);
  const patient = a?.patients as unknown as { full_name: string; phone: string | null } | null;
  const dentist = a?.dentists as unknown as { full_name: string } | null;
  if (!a || !patient) return NextResponse.redirect(new URL("/app/lembretes?erro=nao_encontrado", request.url));

  const text = reminderText(
    clinic?.reminder_template,
    { starts_at: a.starts_at, patientName: patient.full_name, dentistName: dentist?.full_name ?? "" },
    { name: active.clinicName, address: clinic?.address ?? null, timezone: active.timezone },
  );
  const link = whatsappLink(patient.phone, text);
  if (!link) return NextResponse.redirect(new URL("/app/lembretes?erro=sem_telefone", request.url));

  await supabase
    .from("appointments")
    .update({ reminder_status: "sent", reminder_channel: "manual", reminder_sent_at: new Date().toISOString() })
    .eq("id", id)
    .eq("clinic_id", active.clinicId);
  return NextResponse.redirect(link);
}
