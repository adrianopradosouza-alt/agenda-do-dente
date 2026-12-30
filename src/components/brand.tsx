/**
 * Marca do Agenda do Dente. É do produto, não do consultório: as cores são fixas nos arquivos
 * de public/marca e não mudam com a cor nem com o logo escolhidos em Configurações.
 */
export function BrandLogo({ className = "h-8" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/marca/logo.svg" alt="Agenda do Dente" width={371} height={60} className={`w-auto max-w-full ${className}`} />;
}

/** Só o símbolo, para lugares estreitos em que o nome não cabe. */
export function BrandMark({ className = "h-7" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/marca/simbolo.svg" alt="Agenda do Dente" width={56} height={60} className={`w-auto shrink-0 ${className}`} />;
}
