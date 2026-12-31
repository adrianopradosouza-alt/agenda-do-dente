/** Oferta da página de vendas. Mude aqui e a página inteira acompanha. */
export const OFFER = {
  /** Preços por consultório, em reais: um mês, ou o ano inteiro. */
  monthlyPrice: 59.9,
  yearlyPrice: 598.8,
  /** Igual ao padrão de `trial_ends_on` no banco (migração 0004). */
  trialDays: 14,
  /**
   * WhatsApp comercial com DDD, só números (ex.: "11912345678").
   * Enquanto estiver nulo, os botões de WhatsApp não aparecem na página.
   */
  whatsapp: null as string | null,
};

/** Quanto o plano anual economiza em relação a 12 mensalidades. */
export const YEARLY_SAVINGS = OFFER.monthlyPrice * 12 - OFFER.yearlyPrice;

/** Preço por extenso: "R$ 59,90", com espaço que não quebra de linha. */
export function reais(value: number): string {
  return `R$\u00a0${value.toFixed(2).replace(".", ",")}`;
}
