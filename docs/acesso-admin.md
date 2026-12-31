# Acesso ao painel Admin

O painel `/admin` pede a senha e um código de 6 números de um aplicativo autenticador (Google Authenticator, Microsoft
Authenticator ou outro). O código vale por 12 horas em cada aparelho. A agenda do consultório continua abrindo só com a
senha.

## Ligar

1. Rode `supabase/migrations/20261231000021_admin_duas_etapas.sql` no SQL Editor do Supabase.
2. Publique o código. Entre o passo 1 e este, o menu Admin some; o resto do sistema funciona normalmente.
3. Abra **Admin**, leia o QR code com o aplicativo, **guarde a chave** que aparece embaixo e digite o código.

Faça o passo 3 logo depois da publicação: até lá, quem tiver a senha pode ligar o próprio aplicativo.

Ao digitar o código, o Supabase encerra as entradas da mesma conta em aparelhos onde o código nunca foi digitado. Neles,
é só entrar de novo com a senha.

## Perdi ou troquei o celular

**Com a chave guardada:** no aplicativo do celular novo, escolha "Inserir chave de configuração", dê o nome Agenda do
Dente, digite a chave e deixe o tipo "Baseada em tempo". Os códigos voltam a funcionar.

**Sem a chave, ou se o celular foi roubado:** no SQL Editor do Supabase, troque o e-mail e rode:

```sql
delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'SEU-EMAIL');
delete from auth.sessions where user_id = (select id from auth.users where email = 'SEU-EMAIL');
```

Isso desliga o aplicativo antigo e encerra todas as entradas da conta. Entre com a senha e abra **Admin** para ligar o
celular novo. Nenhum dado do sistema é apagado.

Por isso, a conta do Supabase também precisa de verificação em duas etapas: quem entra nela consegue fazer o mesmo.

## Esqueci a senha

O link do e-mail pede o código do aplicativo antes de aceitar a senha nova. Sem o celular e sem a chave, rode antes o SQL
acima.
