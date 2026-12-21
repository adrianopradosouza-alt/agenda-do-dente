# E-mails do Supabase em português

Em **Authentication > Emails > Templates**, troque o assunto e o corpo (aba "Source") de cada modelo.

## Confirm signup

**Assunto:** Confirme seu e-mail no Agenda do Dente

```html
<h2>Bem-vindo(a) ao Agenda do Dente!</h2>
<p>Clique no botão abaixo para confirmar seu e-mail e ativar sua conta.</p>
<p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email" style="display:inline-block;padding:12px 20px;background:#0f766e;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:bold">Confirmar e-mail</a></p>
<p style="color:#64748b;font-size:13px">Se você não criou esta conta, ignore este e-mail.</p>
```

## Reset password

**Assunto:** Crie uma nova senha no Agenda do Dente

```html
<h2>Redefinir senha</h2>
<p>Recebemos um pedido para criar uma nova senha para a sua conta.</p>
<p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery" style="display:inline-block;padding:12px 20px;background:#0f766e;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:bold">Criar nova senha</a></p>
<p style="color:#64748b;font-size:13px">O link vale por 1 hora. Se você não pediu, ignore este e-mail: sua senha continua a mesma.</p>
```

## Change email address

**Assunto:** Confirme seu novo e-mail no Agenda do Dente

```html
<h2>Confirmar novo e-mail</h2>
<p>Clique abaixo para confirmar a troca do e-mail da sua conta para {{ .NewEmail }}.</p>
<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email_change&next=/app" style="display:inline-block;padding:12px 20px;background:#0f766e;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:bold">Confirmar novo e-mail</a></p>
```
