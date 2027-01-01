/** Oferta da página de vendas. Mude aqui e a página inteira acompanha. */
export const OFFER = {
  /** Mensalidade: não é mais oferecida. Só preenche o registro manual de pagamento em /admin. */
  monthlyPrice: 59.9,
  /** Plano anual por consultório, em reais, à vista. O mesmo preço da Hotmart. */
  yearlyPrice: 597,
  /** Parcelamento do plano anual na Hotmart, com juros. Copie da página de pagamento e confira se o preço mudar. */
  installments: { count: 12, value: 61.74 },
  /** Garantia do produto na Hotmart, em dias. Confira em Produto > Garantia se mudar. */
  guaranteeDays: 7,
  /** Igual ao padrão de `trial_ends_on` no banco (migração 0004). */
  trialDays: 14,
  /**
   * WhatsApp comercial com DDD, só números (ex.: "11912345678").
   * Enquanto estiver nulo, os botões de WhatsApp não aparecem na página.
   */
  whatsapp: null as string | null,
  /**
   * Link de pagamento do plano anual na Hotmart (ex.: "https://pay.hotmart.com/X00000000X").
   * Enquanto estiver nulo, o botão de assinar não aparece.
   */
  yearlyCheckout: "https://pay.hotmart.com/E109329543O" as string | null,
};

/** Link de pagamento com o e-mail já preenchido: é ele que liga a compra ao consultório. */
export function yearlyCheckout(email?: string): string | null {
  if (!OFFER.yearlyCheckout) return null;
  const url = new URL(OFFER.yearlyCheckout);
  if (email) url.searchParams.set("email", email);
  return url.toString();
}

/** "até 12 x de R$ 61,74 no cartão (total de R$ 740,88)" */
export function installmentsText(): string {
  const { count, value } = OFFER.installments;
  return `até ${count} x de ${reais(value)} no cartão (total de ${reais(count * value)})`;
}

/** "7 dias de garantia pela Hotmart · Pix, boleto ou cartão em até 12x" */
export function paymentText(): string {
  return `${OFFER.guaranteeDays} dias de garantia pela Hotmart · Pix, boleto ou cartão em até\u00a0${OFFER.installments.count}x`;
}

/** O preço anual à vista dividido por 12. É só uma equivalência: não existe plano mensal. */
export function monthlyEquivalent(): string {
  return reais(OFFER.yearlyPrice / 12);
}

/** Preço por extenso: "R$ 597,00", com espaço que não quebra de linha. */
export function reais(value: number): string {
  return `R$\u00a0${value.toFixed(2).replace(".", ",")}`;
}
