import { NextResponse, type NextRequest } from "next/server";
import { roomUses } from "@/lib/rooms";
import { requireClinic } from "@/lib/session";
import { isDateStr, isTimeStr, timeInTz, zonedToUtc } from "@/lib/time";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Salas ocupadas no horário do formulário: { [id da sala]: "09:00–09:30" }. */
export async function GET(request: NextRequest) {
  const { supabase, active } = await requireClinic();
  const q = request.nextUrl.searchParams;
  const date = q.get("data") ?? "";
  const time = q.get("hora") ?? "";
  const minutes = Number(q.get("duracao"));
  const ignore = q.get("consulta") ?? "";
  if (!isDateStr(date) || !isTimeStr(time) || !(minutes > 0 && minutes <= 720)) {
    return NextResponse.json({ error: "data_invalida" }, { status: 400 });
  }
  const start = zonedToUtc(date, time, active.timezone);
  const end = new Date(start.getTime() + minutes * 60_000);
  const uses = await roomUses(
    supabase,
    active.clinicId,
    start.toISOString(),
    end.toISOString(),
    UUID.test(ignore) ? ignore : undefined,
  );
  const busy: Record<string, string> = {};
  for (const u of uses) {
    busy[u.room_id] ??= `${timeInTz(new Date(u.starts_at), active.timezone)}–${timeInTz(new Date(u.ends_at), active.timezone)}`;
  }
  return NextResponse.json(busy, { headers: { "cache-control": "no-store" } });
}
