# Venda da assinatura anual pela Hotmart

## Como funciona

1. O cliente paga na Hotmart.
2. A Hotmart avisa `/api/hotmart`. Só **compra aprovada** libera; boleto gerado, Pix pendente e cartão recusado não.
3. O consultório é achado pela assinatura (renovação) ou pelo e-mail do dono(a), se for o mesmo da compra.
4. O acesso ganha 1 ano, e o pagamento aparece em **Admin > Pagamentos**.

| Situação | O que acontece |
| --- | --- |
| Comprou antes de criar a conta | A compra espera. Ao criar o consultório com o mesmo e-mail, já nasce liberado |
| Comprou com outro e-mail | O cliente informa e-mail e código da compra em `/assinatura`, ou você vincula em **Admin > Hotmart** |
| Reembolso ou contestação no cartão | O pagamento é cancelado e volta a situação anterior |
| Cancelou a renovação | Usa até o fim do período pago |
| Renovação atrasada | Perde o acesso 7 dias depois do vencimento, como nos outros pagamentos |
| Nova cobrança da mesma assinatura em menos de 300 dias | Não soma mais 1 ano: fica em **Admin > Hotmart** para conferir |

## Ligar

1. Rode `supabase/migrations/20261231000022_hotmart.sql` no SQL Editor **antes** de publicar o código.
2. Na Hotmart, em **Ferramentas > Webhook**, crie uma configuração:
   - URL: a que aparece em **Admin > Hotmart**. Precisa abrir direto, sem redirecionar para outro endereço.
   - Versão: **2.0.0**.
   - Produto: só o Agenda do Dente.
   - Eventos: compra aprovada, compra completa, compra reembolsada e chargeback.
3. Em **Admin > Hotmart**, salve o ID do produto e o hottok.
4. Coloque o link de pagamento em `yearlyCheckout`, em `src/lib/offer.ts`.
5. Use `/comprei` como página de obrigado do produto.

O produto na Hotmart deve ter só o plano **anual**: cada compra aprovada vale 1 ano, seja qual for o valor.

## Se algo não liberar

- **Admin > Hotmart** mostra o último aviso recebido e as compras sem acesso.
- O histórico do webhook, na Hotmart, mostra a resposta de cada aviso e permite reenviar. Reenviar não soma tempo em dobro.
- Resposta 401: hottok diferente do salvo. 503: falta configurar. 500: erro no sistema, veja os registros da Vercel.
