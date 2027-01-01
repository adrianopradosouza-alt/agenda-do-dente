export type Testimonial = { quote: string; name: string; clinic: string; city: string };

/**
 * Depoimentos da página de vendas, de 2 a 3. Publique só depoimentos reais e autorizados por quem escreveu.
 * Enquanto a lista estiver vazia, a seção não aparece na página.
 */
export const TESTIMONIALS: Testimonial[] = [];
