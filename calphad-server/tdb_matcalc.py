"""Converte os TDB abertos da MatCalc para a sintaxe que o pycalphad lê.

Os arquivos originais em db/ não são alterados. O que muda na versão em memória:
  - descrições de fase depois de ">" e marcadores "%" de constituinte principal são removidos
    (as descrições são guardadas à parte, para mostrar na interface);
  - comandos próprios do MatCalc são descartados (REFERENCE_ELEMENT, ADD_COMPOSITION_SET,
    ATTACH_CONTRIBUTION, listas de referências);
  - parâmetros que não entram no equilíbrio são descartados (HMVA: entalpia de vacância; SE);
  - fases ordenadas pelo modelo "split" (ATTACH_CONTRIBUTION) são retiradas: sem a parte
    desordenada a energia delas não faz sentido.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

from pycalphad import Database

KEEP_PARAMS = {"G", "L", "TC", "BMAGN"}


# Fases fora do escopo cujos parâmetros têm erros de digitação no original.
BROKEN_PHASES = ["PDMN_B2", "BCC_DISL"]


def _fix_param(body: str) -> str:
    body = re.sub(r"\s+REF\s*:.*$", "", body, flags=re.I)  # referência bibliográfica
    body = re.sub(r"^(\w+\(\w+);", r"\1,", body)  # "G(G_PHASE;FE:..." -> vírgula
    body = body.replace("6000.00.00", "6000.00")
    return body


@dataclass
class LoadedDb:
    db: Database
    descriptions: dict[str, str] = field(default_factory=dict)
    dropped_phases: list[str] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)


def convert(text: str) -> tuple[str, dict[str, str], list[str], list[str]]:
    text = "\n".join(line.split("$", 1)[0] for line in text.splitlines())
    cmds = [" ".join(c.split()) for c in text.split("!")]
    # Falta um "!" entre alguns parâmetros dos originais: separa os comandos colados.
    cmds = [p.strip() for c in cmds for p in re.split(r"(?<=\S) (?=PARAMETER )", c) if p.strip()]

    split_phases = [c.split()[1].upper() for c in cmds if c.upper().startswith("ATTACH_CONTRIBUTION")]
    split_phases += BROKEN_PHASES
    out: list[str] = []
    desc: dict[str, str] = {}
    unknown: dict[str, int] = {}

    for c in cmds:
        word = c.split()[0].upper()
        if word in ("ELEMENT", "FUNCTION", "TYPE_DEFINITION"):
            out.append(c)
        elif word == "PHASE":
            head, _, tail = c.partition(">")
            name = head.split()[1].upper()
            tail = re.sub(r"\[REFS?:[^\]]*\]|\[C\d[^\]]*\]", "", tail.split(">>")[0]).strip()
            if tail:
                desc[name] = tail
            if name not in split_phases:
                out.append(head.strip())
        elif word in ("CONSTITUENT", "CONST"):
            m = re.match(r"\S+\s+([\w]+)\s*:(.*)", c)
            if not m:
                unknown[c[:40]] = 1
                continue
            name, body = m.group(1).upper(), m.group(2).split(">")[0].replace("%", "")
            if name in split_phases:
                continue
            subl = [s for s in (p.strip(" ,") for p in body.split(":")) if s]
            subl = [",".join(x for x in re.split(r"[\s,]+", s) if x) for s in subl]
            out.append(f"CONSTITUENT {name} :{':'.join(subl)}:")
        elif word in ("PARAMETER", "PARAM"):
            m = re.match(r"\S+\s+(\w+)\s*\(\s*(\w+)", c)
            if not m:
                unknown[c[:40]] = 1
                continue
            if m.group(1).upper() in KEEP_PARAMS and m.group(2).upper() not in split_phases:
                out.append("PARAMETER " + _fix_param(c.split(None, 1)[1]))
        else:
            unknown[word] = unknown.get(word, 0) + 1

    notes = [f"{k}: {n} comando(s) ignorado(s)" for k, n in unknown.items()]
    out.insert(0, "TYPE_DEFINITION % SEQ *")
    return " !\n".join(out) + " !\n", desc, split_phases, notes


def load(path: Path) -> LoadedDb:
    text, desc, dropped, notes = convert(path.read_text(encoding="latin-1"))
    return LoadedDb(Database.from_string(text, fmt="tdb"), desc, dropped, notes)
