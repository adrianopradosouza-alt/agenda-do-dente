"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { optStr, str } from "@/lib/form";
import { errorCode } from "@/lib/messages";
import { requireClinic } from "@/lib/session";

const BACK = "/app/pedidos";

export async function approveRequest(form: FormData) {
  const { supabase } = await requireClinic();
  const id = str(form, "id");
  const { error } = await supabase.rpc("booking_approve", {
    p_request: id,
    // Só vai quando escolhida: sem salas, a chamada é a mesma de antes.
    ...(optStr(form, "sala") ? { p_room: str(form, "sala") } : {}),
  });
  if (error) redirect(`${BACK}?erro=${errorCode(error)}`);
  revalidatePath("/app", "layout");
  redirect(`${BACK}?aprovado=${id}`);
}

export async function rejectRequest(form: FormData) {
  const { supabase } = await requireClinic();
  const id = str(form, "id");
  const { error } = await supabase.rpc("booking_reject", { p_request: id });
  if (error) redirect(`${BACK}?erro=${errorCode(error)}`);
  revalidatePath("/app", "layout");
  redirect(`${BACK}?recusado=${id}`);
}
