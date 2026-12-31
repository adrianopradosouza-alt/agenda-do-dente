#!/usr/bin/env python3
"""Lê SUPABASE_DB_URL e devolve o endereço do banco pronto para usar.

Conserta o que costuma vir errado ao colar: espaços, aspas, colchetes de [YOUR-PASSWORD] e símbolos na senha.
Se existir SUPABASE_DB_PASSWORD, a senha vem dela, e a que estiver no endereço é ignorada.
O repositório é público, e os registros do Actions também: as mensagens dizem qual parte está errada, nunca o valor.
"""
import os, re, sys
from urllib.parse import quote

def fail(text):
    print(f"::error::SUPABASE_DB_URL: {text} (veja docs/backup.md)", file=sys.stderr)
    sys.exit(1)

raw = re.sub(r"\s+", "", os.environ.get("SUPABASE_DB_URL", "")).strip("\"'`")
found = re.search(r"postgres(?:ql)?://([^:@/]+):(.*)@([^@/:]+):?(\d*)(/[^@\"'`]*)?$", raw)
if not found:
    fail("não parece um endereço completo. Ele começa com postgresql:// e termina com /postgres")
user, password, host, port, _ = found.groups()
if not host.endswith(".pooler.supabase.com"):
    fail("não é o do Session pooler")
if not re.fullmatch(r"postgres\.[a-z0-9]+", user):
    fail("o usuário deveria ser postgres.<projeto>, como no Session pooler")
if port != "5432":
    fail("a porta deveria ser 5432. Copie o Session pooler, não o Transaction pooler")
separate = os.environ.get("SUPABASE_DB_PASSWORD", "").strip()
if separate:
    password = quote(separate, safe="")
password = re.sub(r"^[\[<{(]+|[\]>})]+$", "", password)
if not password or password.upper() in ("YOUR-PASSWORD", "YOUR_PASSWORD", "SUASENHA"):
    fail("falta trocar [YOUR-PASSWORD] pela senha do banco")
if not re.fullmatch(r"(?:[A-Za-z0-9._~-]|%[0-9A-Fa-f]{2})+", password):
    password = quote(password, safe="")
if not re.fullmatch(r"[A-Za-z0-9]+", password):
    print("::warning::A senha do banco não tem só letras e números. Se o acesso for recusado, comece por ela.", file=sys.stderr)
print(f"postgresql://{user}:{password}@{host}:5432/postgres")
