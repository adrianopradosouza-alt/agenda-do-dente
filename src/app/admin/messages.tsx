import { Alert } from "@/components/ui";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";

const OK: Record<string, string> = {
  pagamento: "Pagamento registrado e acesso liberado.",
  hotmart: "Ligação com a Hotmart salva.",
  vinculo: "Compra vinculada e acesso liberado por 1 ano.",
  acesso: "Alterações salvas.",
  cancelado: "Registro cancelado. O vencimento anterior voltou.",
  cancelado_sem_mudar: "Registro cancelado. A situação do consultório não mudou; confira o vencimento na ficha dele.",
};

export function Messages({ params }: { params: Record<string, string | string[] | undefined> }) {
  const erro = messageFor(sp(params.erro));
  const ok = OK[sp(params.ok) ?? ""];
  if (erro) return <Alert>{erro}</Alert>;
  return ok ? <Alert kind="success">{ok}</Alert> : null;
}
