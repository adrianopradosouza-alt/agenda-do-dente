#!/usr/bin/env python3
"""Compara a cópia guardada com uma cópia tirada do banco restaurado: estrutura, permissões e todos os registros.

Mostra só nomes de tabelas, nunca o conteúdo: os registros do GitHub Actions são públicos.
Uso: comparar-copias.py <cópia guardada> <cópia do banco restaurado> [--sem-sessoes]
--sem-sessoes ignora os logins abertos, que mudam sozinhos enquanto alguém usa o sistema.
"""
import re, sys
from pathlib import Path

SESSIONS = {f'"auth"."{t}"' for t in ("sessions", "refresh_tokens", "mfa_amr_claims", "audit_log_entries")} if "--sem-sessoes" in sys.argv else set()

# O próprio Supabase muda estas tabelas, ou a lista é refeita ao reenviar as imagens.
def ignored(table):
    return table in SESSIONS or (table.startswith(('"storage".', '"supabase_functions".')) and table != '"storage"."buckets"')

def tables(path):
    found, current = {}, None
    # Só "\n" separa linhas: um registro pode ter outros separadores Unicode no texto.
    for line in Path(path).read_text(encoding="utf-8").split("\n"):
        if current is None:
            head = re.match(r'COPY ("[^"]+"\."[^"]+") \((.*)\) FROM stdin;$', line)
            if head:
                current = found[head[1]] = [head[2].split(", ")]
        elif line == "\\.":
            current = None
        else:
            current.append(line.split("\t"))
    return found

def rows(table, columns):
    order = [table[0].index(c) for c in columns]
    return sorted("\t".join(r[i] for i in order) for r in table[1:])

def lines(path):
    return sorted(l for l in Path(path).read_text(encoding="utf-8").split("\n") if l.strip() and not l.startswith(("--", "\\")))

old, new = Path(sys.argv[1]), Path(sys.argv[2])
problems = []
for name in ("schema.sql", "regras-armazenamento.sql"):
    if lines(old / name) != lines(new / name):
        problems.append(f"{name}: a estrutura ou as permissões voltaram diferentes")

before, after = tables(old / "data.sql"), tables(new / "data.sql")
checked = 0
for name, table in before.items():
    if ignored(name):
        continue
    if name not in after or set(table[0]) - set(after[name][0]):
        if len(table) > 1:
            problems.append(f"{name}: não voltou inteira")
    elif rows(table, table[0]) != rows(after[name], table[0]):
        problems.append(f"{name}: os registros não batem")
    checked += 1

for essential in ('"auth"."users"', '"public"."clinics"', '"public"."patients"'):
    if len(before.get(essential, [])) < 2:
        problems.append(f"{essential}: vazia ou ausente na cópia")

for problem in problems:
    print(f"::error::{problem}")
if problems:
    sys.exit(1)
print(f"{checked} tabelas conferidas: registros, estrutura e permissões iguais aos da cópia.")
