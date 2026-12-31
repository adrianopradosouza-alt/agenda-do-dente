import type { PaymentMethod } from "@/lib/admin";
import { dateInTz } from "@/lib/time";

/** Endereço que recebe os avisos da Hotmart (webhook). */
export const HOTMART_PATH = "/api/hotmart";

export type HotmartNotice = {
  event: string;
  data: {
    product_id: string;
    transaction: string;
    buyer_email: string;
    buyer_name: string;
    subscriber_code: string;
    amount_cents: number | null;
    method: PaymentMethod;
    paid_on: string | null;
  };
};

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

function methodOf(type: string): PaymentMethod {
  if (type === "PIX") return "pix";
  if (type === "BILLET") return "boleto";
  return type.includes("CARD") ? "card" : "other";
}

/** Valor em centavos. Só reais: um valor em outra moeda fica para conferir no painel. */
function centsOf(price: Json): number | null {
  const currency = text(price.currency_value) || text(price.currency_code);
  const cents = Math.round(Number(price.value) * 100);
  return (currency === "" || currency === "BRL") && cents >= 1 && cents <= 10_000_000 ? cents : null;
}

/** Lê o aviso (versão 2.0.0 da Hotmart) e fica só com o necessário. Nulo se não for um aviso. */
export function parseNotice(body: unknown): HotmartNotice | null {
  const root = obj(body);
  const event = text(root.event);
  if (!event || !root.data) return null;
  const data = obj(root.data);
  const purchase = obj(data.purchase);
  const buyer = obj(data.buyer);
  const approved = new Date(Number(purchase.approved_date) || NaN);
  return {
    event,
    data: {
      product_id: text(obj(data.product).id),
      transaction: text(purchase.transaction),
      buyer_email: text(buyer.email),
      buyer_name: text(buyer.name),
      subscriber_code: text(obj(obj(data.subscription).subscriber).code),
      amount_cents: centsOf(obj(purchase.price)),
      method: methodOf(text(obj(purchase.payment).type).toUpperCase()),
      paid_on: Number.isNaN(approved.getTime()) ? null : dateInTz(approved, "America/Sao_Paulo"),
    },
  };
}
