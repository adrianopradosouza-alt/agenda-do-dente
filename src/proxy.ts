import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  try {
    return await updateSession(request);
  } catch (error) {
    // Mostra o motivo (ex.: variável de ambiente faltando) em vez de um erro genérico.
    const message = error instanceof Error ? error.message : "Erro desconhecido";
    console.error("[proxy]", message);
    return new NextResponse(`Erro de configuração do servidor: ${message}`, {
      status: 500,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
