"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ACTIVE_CLINIC_COOKIE, getMemberships } from "@/lib/session";

export async function switchClinic(form: FormData) {
  const clinicId = String(form.get("clinic_id") ?? "");
  const memberships = await getMemberships();
  if (!memberships.some((m) => m.clinicId === clinicId)) return;
  (await cookies()).set(ACTIVE_CLINIC_COOKIE, clinicId, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/app", "layout");
  redirect("/app");
}
