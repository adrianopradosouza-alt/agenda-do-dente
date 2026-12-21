import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/** Cliente sem sessão, para páginas públicas (ex.: agendamento online do paciente). */
export function createPublicClient() {
  return createClient(env.supabaseUrl, env.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
