import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ConfirmForm } from "@/components/confirm";
import { Alert, Button, ButtonLink, Card, Select, Skeleton } from "@/components/ui";
import { formatPhone, whatsappLink } from "@/lib/agenda";
import type { BookingRequestRow } from "@/lib/booking";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { isManager } from "@/lib/roles";
import { getRooms, roomUses } from "@/lib/rooms";
import { requireClinic } from "@/lib/session";
import { dateInTz, formatDateLong, timeInTz } from "@/lib/time";
import { siteOrigin } from "@/lib/url";
import { approveRequest, rejectRequest } from "./actions";

const SELECT = "id, starts_at, ends_at, full_name, phone, email, notes, status, appointment_id, created_at, decided_at, dentists(full_name, color)";

export default function PedidosPage({ searchParams }: PageProps<"/app/pedidos">) {
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Pedidos de agendamento</h1>
        <p className="text-sm text-slate-600">
          Pacientes que escolheram um horário pelo link do consultório. O horário fica reservado até você aprovar ou
          recusar.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <List searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/app/pedidos">["searchParams"] }) {
  const params = await searchParams;
  const { supabase, active } = await requireClinic();
  const tz = active.timezone;
  const nowIso = new Date().toISOString();

  const [{ data: pendingData }, { data: recentData }, { data: clinic }, allRooms] = await Promise.all([
    supabase
      .from("booking_requests")
      .select(SELECT)
      .eq("clinic_id", active.clinicId)
      .eq("status", "pending")
      .gte("starts_at", nowIso)
      .order("starts_at"),
    supabase
      .from("booking_requests")
      .select(SELECT)
      .eq("clinic_id", active.clinicId)
      .neq("status", "pending")
      .order("decided_at", { ascending: false })
      .limit(15),
    supabase.from("clinics").select("booking_enabled, booking_slug").eq("id", active.clinicId).single(),
    getRooms(supabase, active.clinicId),
  ]);
  const pending = (pendingData ?? []) as unknown as BookingRequestRow[];
  const recent = (recentData ?? []) as unknown as BookingRequestRow[];
  const rooms = (allRooms ?? []).filter((r) => r.active);
  const uses =
    rooms.length && pending.length
      ? await roomUses(
          supabase,
          active.clinicId,
          pending[0].starts_at,
          new Date(Math.max(...pending.map((r) => Date.parse(r.ends_at)))).toISOString(),
        )
      : [];
  const roomBusy = (roomId: string, r: BookingRequestRow) =>
    uses.some(
      (u) =>
        u.room_id === roomId &&
        Date.parse(u.starts_at) < Date.parse(r.ends_at) &&
        Date.parse(u.ends_at) > Date.parse(r.starts_at),
    );
  const origin = await siteOrigin();
  const link = clinic?.booking_slug ? `${origin}/agendar/${clinic.booking_slug}` : null;

  const when = (r: BookingRequestRow) =>
    `${formatDateLong(dateInTz(new Date(r.starts_at), tz)).toLowerCase()}, às ${timeInTz(new Date(r.starts_at), tz)}`;

  // Depois de aprovar/recusar: botão para avisar o paciente no WhatsApp.
  const decidedId = sp(params.aprovado) ?? sp(params.recusado);
  const decided = decidedId ? recent.find((r) => r.id === decidedId) : undefined;
  let notice: ReactNode = null;
  if (decided) {
    const first = decided.full_name.split(" ")[0];
    const text =
      decided.status === "approved"
        ? `Olá, ${first}! Sua consulta no ${active.clinicName} está confirmada para ${when(decided)}, com ${decided.dentists?.full_name}. Até lá!`
        : `Olá, ${first}! Infelizmente não conseguimos atender no horário pedido (${when(decided)}).${link ? ` Você pode escolher outro horário aqui: ${link}` : ""}`;
    const wa = whatsappLink(decided.phone, text);
    notice = (
      <Alert kind="success">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>
            {decided.status === "approved" ? "Pedido aprovado e consulta colocada na agenda." : "Pedido recusado. O horário foi liberado."}{" "}
            Avise {decided.full_name}:
          </span>
          {wa ? (
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Avisar no WhatsApp
            </a>
          ) : null}
        </div>
      </Alert>
    );
  }
  const erro = messageFor(sp(params.erro));

  return (
    <>
      {erro ? <Alert>{erro}</Alert> : null}
      {notice}
      {!clinic?.booking_enabled ? (
        <Alert>
          O agendamento online está desligado.{" "}
          {isManager(active.role) ? (
            <Link href="/app/configuracoes#agendamento-online" className="font-semibold underline">
              Ligar em Configurações
            </Link>
          ) : (
            "Peça ao dono ou administrador para ligar em Configurações."
          )}
        </Alert>
      ) : link ? (
        <p className="text-sm text-slate-600">
          Link para os pacientes:{" "}
          <a href={link} target="_blank" rel="noopener noreferrer" className="font-medium text-brand hover:underline">
            {link}
          </a>
        </p>
      ) : null}

      <Card className="p-0">
        <div className="border-b border-slate-100 px-6 py-3 font-semibold">
          Aguardando aprovação ({pending.length})
        </div>
        {pending.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm text-slate-500">Nenhum pedido aguardando.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {pending.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-4 px-6 py-4">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.dentists?.color }} />
                <div className="min-w-48 flex-1">
                  <div className="font-medium">{r.full_name}</div>
                  <div className="text-sm text-slate-700">
                    {when(r)} · {r.dentists?.full_name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {[formatPhone(r.phone), r.email].filter(Boolean).join(" · ")}
                  </div>
                  {r.notes ? <div className="mt-1 text-xs text-slate-600">“{r.notes}”</div> : null}
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <ConfirmForm action={approveRequest} confirm={{ title: `Aprovar o pedido de ${r.full_name}?`, message: `A consulta entra na agenda: ${when(r)}, com ${r.dentists?.full_name}.`, details: rooms.length ? [{ label: "Sala", name: "sala" }] : undefined }} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    {rooms.length > 0 ? (
                      <Select label="Sala (opcional)" name="sala" defaultValue="">
                        <option value="">Sem sala definida</option>
                        {rooms.map((room) => (
                          <option key={room.id} value={room.id} disabled={roomBusy(room.id, r)}>
                            {room.name}
                            {roomBusy(room.id, r) ? " (ocupada)" : ""}
                          </option>
                        ))}
                      </Select>
                    ) : null}
                    <Button>Aprovar</Button>
                  </ConfirmForm>
                  <ConfirmForm action={rejectRequest} confirm={{ title: `Recusar o pedido de ${r.full_name}?`, message: `O horário (${when(r)}) volta a ficar livre.`, danger: true }}>
                    <input type="hidden" name="id" value={r.id} />
                    <Button variant="danger">Recusar</Button>
                  </ConfirmForm>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {recent.length > 0 ? (
        <Card className="p-0">
          <div className="border-b border-slate-100 px-6 py-3 font-semibold">Decididos recentemente</div>
          <ul className="divide-y divide-slate-100">
            {recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-6 py-3 text-sm">
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    r.status === "approved" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"
                  }`}
                >
                  {r.status === "approved" ? "Aprovado" : "Recusado"}
                </span>
                <span className="font-medium">{r.full_name}</span>
                <span className="text-slate-600">
                  {when(r)} · {r.dentists?.full_name}
                </span>
                {r.appointment_id ? (
                  <ButtonLink href={`/app/consultas/${r.appointment_id}`} variant="secondary" className="ml-auto px-3 py-1">
                    Ver consulta
                  </ButtonLink>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
