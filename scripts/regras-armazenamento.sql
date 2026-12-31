-- Gera o SQL das regras de acesso aos arquivos (logos e exames). O "supabase db dump" não inclui essas regras,
-- e sem elas ninguém abre nem envia imagens depois de restaurar.
select format('drop policy if exists %I on storage.objects;', policyname) || E'\n' ||
  format('create policy %I on storage.objects as %s for %s to %s%s%s;', policyname, permissive, cmd,
    (select string_agg(quote_ident(r), ', ') from unnest(roles) r),
    ' using (' || qual || ')', ' with check (' || with_check || ')')
from pg_policies where schemaname = 'storage' and tablename = 'objects' and (qual is not null and with_check is not null)
union all
select format('drop policy if exists %I on storage.objects;', policyname) || E'\n' ||
  format('create policy %I on storage.objects as %s for %s to %s%s;', policyname, permissive, cmd,
    (select string_agg(quote_ident(r), ', ') from unnest(roles) r),
    coalesce(' using (' || qual || ')', ' with check (' || with_check || ')'))
from pg_policies where schemaname = 'storage' and tablename = 'objects' and (qual is null or with_check is null)
order by 1;
