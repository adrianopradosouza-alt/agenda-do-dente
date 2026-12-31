/** Oferta da página de vendas. Mude aqui e a página inteira acompanha. */
export const OFFER = {
  /** Plano único, anual, por consultório: valor de cada mês, em reais. */
  monthlyPrice: 49.9,
  /** Igual ao padrão de `trial_ends_on` no banco (migração 0004). */
  trialDays: 14,
  /**
   * WhatsApp comercial com DDD, só números (ex.: "11912345678").
   * Enquanto estiver nulo, os botões de WhatsApp não aparecem na página.
   */
  whatsapp: null as string | null,
};

/** Total do plano anual: 12 meses. Conta em centavos para não sobrar fração. */
export const YEARLY_TOTAL = (Math.round(OFFER.monthlyPrice * 100) * 12) / 100;

/** Preço por extenso: "R$ 49,90", com espaço que não quebra de linha. */
export function reais(value: number): string {
  return `R$\u00a0${value.toFixed(2).replace(".", ",")}`;
}
