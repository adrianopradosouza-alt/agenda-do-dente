import { parseNotice } from "@/lib/hotmart";
import { createPublicClient } from "@/lib/supabase/public";

const STATUS: Record<string, number> = { token_invalido: 401, nao_configurado: 503 };

/**
 * Avisos da Hotmart. Quem confere o código secreto e decide o que liberar é o banco (hotmart_notify).
 * Resposta diferente de 200 faz a Hotmart tentar de novo, então só erro de verdade responde assim.
 */
export async function POST(request: Request) {
  const token = request.headers.get("x-hotmart-hottok") ?? "";
  if (!token) return Response.json({ resultado: "token_invalido" }, { status: 401 });
  const notice = parseNotice(await request.json().catch(() => null));
  if (!notice) return Response.json({ resultado: "aviso_invalido" }, { status: 400 });

  const { data, error } = await createPublicClient().rpc("hotmart_notify", {
    p_token: token,
    p_event: notice.event,
    p_data: notice.data,
  });
  if (error) {
    // Sem dados do comprador no registro.
    console.error("[hotmart]", notice.event, error.code, error.message);
    return Response.json({ resultado: "erro" }, { status: 500 });
  }
  const result = String(data);
  if (result !== "token_invalido") console.log("[hotmart]", notice.event, result);
  return Response.json({ resultado: result }, { status: STATUS[result] ?? 200 });
}
