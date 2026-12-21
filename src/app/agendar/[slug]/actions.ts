"use server";

import { redirect } from "next/navigation";
import { qs, str } from "@/lib/form";
import { errorCode } from "@/lib/messages";
import { createPublicClient } from "@/lib/supabase/public";

export async function requestBooking(form: FormData) {
  const slug = str(form, "slug").toLowerCase();
  const dentista = str(form, "dentista");
  const dia = str(form, "dia");
  const hora = str(form, "hora");
  const base = `/agendar/${encodeURIComponent(slug)}`;
  const back = (erro: string) => redirect(`${base}${qs({ dentista, dia, hora, erro })}`);

  // Campo escondido: só robôs preenchem.
  if (str(form, "site")) redirect(`${base}?enviado=1`);
  if (form.get("aceite") !== "on") back("aceite_obrigatorio_paciente");
  const name = str(form, "nome");
  const phone = str(form, "celular");
  if (name.length < 2 || !phone) back("campos_obrigatorios");

  const supabase = createPublicClient();
  const { error } = await supabase.rpc("booking_request", {
    p_slug: slug,
    p_dentist: dentista,
    p_starts: hora,
    p_name: name.slice(0, 160),
    p_phone: phone,
    p_email: str(form, "email").slice(0, 200) || null,
    p_notes: str(form, "obs").slice(0, 500) || null,
  });
  if (error) {
    const code = errorCode(error);
    if (code === "horario_indisponivel") redirect(`${base}${qs({ dentista, dia, erro: code })}`);
    back(code);
  }
  redirect(`${base}${qs({ enviado: "1", dentista, hora })}`);
}
