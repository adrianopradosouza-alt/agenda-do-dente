import type { requireClinic } from "@/lib/session";

export type Room = { id: string; name: string; active: boolean };

type Supabase = Awaited<ReturnType<typeof requireClinic>>["supabase"];

/** Situações em que a consulta ocupa a sala (as mesmas da regra do banco). */
export const OCCUPYING = ["scheduled", "confirmed", "done"];

/**
 * Salas do consultório, ou null se o SQL das salas ainda não foi rodado.
 * Nesse caso o sistema funciona como antes, sem salas.
 */
export async function getRooms(supabase: Supabase, clinicId: string): Promise<Room[] | null> {
  const { data, error } = await supabase
    .from("rooms")
    .select("id, name, active")
    .eq("clinic_id", clinicId)
    .limit(1000);
  if (error) return null;
  // Ordem natural: "Sala 2" antes de "Sala 10".
  return (data as Room[]).sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
}

export type RoomUse = { room_id: string; starts_at: string; ends_at: string };

/** Consultas que ocupam alguma sala no intervalo. */
export async function roomUses(
  supabase: Supabase,
  clinicId: string,
  from: string,
  to: string,
  ignoreAppointment?: string,
): Promise<RoomUse[]> {
  let q = supabase
    .from("appointments")
    .select("room_id, starts_at, ends_at")
    .eq("clinic_id", clinicId)
    .not("room_id", "is", null)
    .in("status", OCCUPYING)
    .lt("starts_at", to)
    .gt("ends_at", from)
    .order("starts_at");
  if (ignoreAppointment) q = q.neq("id", ignoreAppointment);
  return ((await q).data ?? []) as RoomUse[];
}
