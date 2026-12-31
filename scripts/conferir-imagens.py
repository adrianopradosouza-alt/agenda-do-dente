#!/usr/bin/env python3
"""Confere as imagens do backup, sem mostrar nomes nem quantidades.

conferir-imagens.py <esperadas.tsv> <na cópia.tsv>   compara nome e tamanho, e imprime uma amostra para abrir
conferir-imagens.py --abrir <amostra.txt> <pasta>    confere se os arquivos baixados são mesmo imagens ou PDF
"""
import random, sys
from pathlib import Path

def fail(text):
    print(f"::error::{text}", file=sys.stderr)
    sys.exit(1)

def read(path):
    return [l.split("\t") for l in Path(path).read_text(encoding="utf-8").split("\n") if l]

if sys.argv[1] == "--abrir":
    for name in Path(sys.argv[2]).read_text().split():
        file = Path(sys.argv[3]) / name
        head = file.read_bytes()[:12] if file.exists() else b""
        if not (head.startswith((b"\xff\xd8\xff", b"\x89PNG", b"%PDF")) or (head[:4] == b"RIFF" and head[8:] == b"WEBP")):
            fail("Uma imagem da cópia não abre")
    print("Imagens: a cópia tem todas as da ficha, e as sorteadas abrem.")
else:
    saved = {name: int(size) for name, size in read(sys.argv[2])}
    expected = read(sys.argv[1])
    if any(name not in saved for name, _ in expected):
        fail("Falta na cópia uma imagem que está na ficha")
    if any(size and saved[name] != int(size) for name, size in expected):
        fail("Uma imagem da cópia tem tamanho diferente do original")
    print("\n".join(random.sample([n for n, _ in expected], min(20, len(expected)))), end="")
