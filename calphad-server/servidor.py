"""Servidor local de fases do MatSel (FastAPI + pycalphad). Escuta só em 127.0.0.1:8765."""
from __future__ import annotations

import asyncio
import hashlib
import json
import math
import os
from concurrent.futures import ProcessPoolExecutor
from concurrent.futures.process import BrokenProcessPool
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

import uvicorn
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

import motor
from fases import MASSA, SISTEMAS, grupo, nome
from microestrutura import prever

VERSAO = 5  # aumente ao mudar o cálculo: invalida o cache
CACHE = Path(__file__).parent / "cache"
N_PROC = max(2, min(6, (os.cpu_count() or 4) // 2))
POOL: ProcessPoolExecutor | None = None


@asynccontextmanager
async def vida(_: FastAPI):
    global POOL
    CACHE.mkdir(exist_ok=True)
    POOL = ProcessPoolExecutor(N_PROC)
    for _i in range(N_PROC):  # carrega as bases enquanto o usuário abre o app
        POOL.submit(motor.aquecer)
    yield
    POOL.shutdown(wait=False, cancel_futures=True)


app = FastAPI(title="MatSel - fases (CALPHAD)", lifespan=vida)


class Pedido(BaseModel):
    sistema: Literal["aco", "al"]
    composicao: dict[str, float] = Field(description="% em massa por elemento; o elemento base é o balanço")
    grafita: bool = False


class PedidoEq(Pedido):
    T: float


class PedidoStep(Pedido):
    Tmin: float | None = None
    Tmax: float | None = None
    passo: float = Field(10, ge=2, le=50)
    scheil: bool = True


def preparar(p: Pedido) -> dict:
    s = SISTEMAS[p.sistema]
    b = s["base"]
    elems_db = set(MASSA) & {e for e in motor.base(p.sistema).db.elements}
    w, ignorados, avisos = {}, [], []
    for el, val in p.composicao.items():
        el = el.strip().upper()
        if el == b:
            continue
        if not math.isfinite(val) or val < 0:
            raise HTTPException(422, f"Valor inválido para {el}: {val}")
        if val == 0:
            continue
        if el not in elems_db or el in s["fora"]:
            ignorados.append({"elemento": el.capitalize(), "pct": val, "motivo": "fora da base termodinâmica"})
        elif val < 5e-4:
            ignorados.append({"elemento": el.capitalize(), "pct": val, "motivo": "teor desprezível (< 0,0005 %)"})
        else:
            w[el] = val
    soma = sum(w.values())
    if soma >= 50:
        raise HTTPException(422, f"Os elementos de liga somam {soma:.1f} %: a base {b.capitalize()} precisa ser majoritária.")
    if not w:
        raise HTTPException(422, "Informe pelo menos um elemento de liga presente na base.")
    w[b] = 100 - soma
    x = motor.massa_para_molar(w)
    for el, lim in s["limites"].items():
        if w.get(el, 0) > lim:
            avisos.append(f"{el.capitalize()} = {w[el]:g} % está acima do limite de validade da base ({lim:g} %): extrapolação.")
    if p.sistema == "al" and x["AL"] < 0.9:
        avisos.append("Menos de 90 % de Al em átomos: fora da faixa em que a base foi otimizada.")
    for i in ignorados:
        if i["pct"] >= 0.1:
            avisos.append(f"{i['elemento']} ({i['pct']:g} %) não entra no cálculo: as fases que ele forma não aparecem.")
    return {"w": w, "x": x, "base": b, "ignorados": ignorados, "avisos": avisos}


def formatar(fs: dict) -> list[dict]:
    """Frações molares -> massa, com nomes, da maior para a menor."""
    m = {k: f["n"] * sum(f["x"][e] * MASSA[e] for e in f["x"]) for k, f in fs.items()}
    t = sum(m.values())
    out = [{"fase": k, "nome": nome(k), "grupo": grupo(k), "massa": 100 * m[k] / t, "molar": 100 * f["n"],
            "comp": {e.capitalize(): round(c, 4) for e, c in motor.molar_para_massa(f["x"]).items() if c > 5e-3}}
           for k, f in fs.items()]
    return sorted(out, key=lambda f: -f["massa"])


async def no_pool(fn, *args):
    """Roda no pool. Falta de memória ou processo morto viram mensagem clara, e o pool é refeito."""
    global POOL
    pool = POOL
    try:
        return await asyncio.get_running_loop().run_in_executor(pool, fn, *args)
    except BrokenProcessPool:
        if POOL is pool:
            POOL = ProcessPoolExecutor(N_PROC)
        raise HTTPException(500, "Um processo de cálculo parou. Tente calcular de novo.") from None
    except MemoryError:
        raise HTTPException(500, "Faltou memória para esta composição. Feche outros programas ou retire elementos de teor muito baixo.") from None


async def calcular(prep: dict, p: Pedido, Ts: list[float]) -> dict[float, dict | None]:
    """Divide as temperaturas entre os processos (blocos contíguos)."""
    if not Ts:
        return {}
    n = min(N_PROC, max(1, math.ceil(len(Ts) / 3)))
    blocos = [Ts[i::n] for i in range(n)]
    rs = await asyncio.gather(*(
        no_pool(motor.pontos, p.sistema, prep["x"], prep["base"], bl, p.grafita) for bl in blocos))
    return {T: r for bl, res in zip(blocos, rs) for T, r in zip(bl, res)}


def _assinatura(fs: dict | None):
    return None if fs is None else frozenset(k for k, f in fs.items() if f["n"] > 1e-5)


async def varrer(prep: dict, p: PedidoStep, Tmin: float, Tmax: float) -> list[tuple[float, dict]]:
    n = round((Tmax - Tmin) / p.passo)
    pts = await calcular(prep, p, [round(Tmin + (Tmax - Tmin) * i / n, 2) for i in range(n + 1)])
    # Refina onde o conjunto de fases muda, até ~1 °C.
    for _ in range(4):
        ok = sorted(T for T, f in pts.items() if f is not None)
        novos = []
        for a, b in zip(ok, ok[1:]):
            if b - a > 1.01 and _assinatura(pts[a]) != _assinatura(pts[b]):
                k = 3 if b - a > 4 else 2
                novos += [round(a + (b - a) * j / k, 2) for j in range(1, k)]
        novos = [T for T in novos if T not in pts]
        if not novos:
            break
        pts.update(await calcular(prep, p, novos))
    return sorted((T, f) for T, f in pts.items() if f is not None)


def criticas(sistema: str, pts: list[tuple[float, dict]], cr: float = 0) -> dict:
    """Temperaturas de transformação, lidas no ponto médio entre os dois cálculos vizinhos."""
    Ts = [T for T, _ in pts]

    def fr(i, k):
        return pts[i][1].get(k, {"n": 0})["n"]

    def meio(i):
        return round((Ts[i] + Ts[i + 1]) / 2, 1)

    matriz = ["AUSTENITA", "FERRITA"] if sistema == "aco" else ["AL_CFC"]
    N = range(len(pts) - 1)
    out: dict[str, float | None] = {}
    liq = [fr(i, "LIQUID") > 1e-4 for i in range(len(pts))]
    sol = [any(fr(i, m) > 1e-4 for m in matriz) for i in range(len(pts))]
    out["liquidus"] = next((meio(i) for i in reversed(N) if sol[i] and not sol[i + 1]), None)
    out["solidus"] = next((meio(i) for i in N if not liq[i] and liq[i + 1]), None)
    # Em inoxidáveis austeníticos e duplex, Ae1/Ae3 não têm uso prático.
    if sistema == "aco" and cr < 16:
        aus = [fr(i, "AUSTENITA") > 1e-4 for i in range(len(pts))]
        fer = [fr(i, "FERRITA") > 1e-4 for i in range(len(pts))]
        cem = [fr(i, "CEMENTITE") > 1e-4 for i in range(len(pts))]
        topo = out["solidus"] or 1300
        out["ae1"] = next((meio(i) for i in N if not aus[i] and aus[i + 1]), None)
        out["ae3"] = next((meio(i) for i in N if fer[i] and not fer[i + 1] and aus[i + 1] and Ts[i] < topo), None)
        out["acm"] = next((meio(i) for i in N if cem[i] and not cem[i + 1] and aus[i + 1] and not fer[i + 1]), None)
    return out


def estabilidade(pts: list[tuple[float, dict]]) -> list[dict]:
    """Para cada fase: faixa de temperatura em que existe e fração máxima."""
    Ts = [T for T, _ in pts]
    out = []
    for k in {k for _, f in pts for k in f}:
        idx = [i for i, (_, f) in enumerate(pts) if f.get(k, {"n": 0})["n"] > 1e-5]
        if not idx:
            continue
        a, b = idx[0], idx[-1]
        imax = max(idx, key=lambda i: pts[i][1][k]["n"])
        out.append({"fase": k, "nome": nome(k), "grupo": grupo(k),
                    "de": None if a == 0 else round((Ts[a - 1] + Ts[a]) / 2, 1),
                    "ate": None if b == len(Ts) - 1 else round((Ts[b] + Ts[b + 1]) / 2, 1),
                    "max_molar": 100 * pts[imax][1][k]["n"], "T_max": Ts[imax]})
    return sorted(out, key=lambda f: -f["max_molar"])


_EM_CURSO: dict[str, asyncio.Future] = {}


async def com_cache(tipo: str, prep: dict, extra: dict, fn):
    chave = json.dumps([VERSAO, tipo, {k: round(a, 5) for k, a in sorted(prep["w"].items())}, extra], sort_keys=True)
    arq = CACHE / (hashlib.sha256(chave.encode()).hexdigest()[:24] + ".json")
    if arq.exists():
        return json.loads(arq.read_text(encoding="utf-8"))
    if arq.name in _EM_CURSO:
        return await asyncio.shield(_EM_CURSO[arq.name])
    fut = _EM_CURSO[arq.name] = asyncio.ensure_future(fn())
    try:
        r = await asyncio.shield(fut)
        arq.write_text(json.dumps(r, ensure_ascii=False), encoding="utf-8")
        return r
    finally:
        _EM_CURSO.pop(arq.name, None)


def cabecalho(p: Pedido, prep: dict) -> dict:
    return {"sistema": p.sistema, "base_dados": SISTEMAS[p.sistema]["nome"],
            "composicao": {k.capitalize(): round(a, 4) for k, a in prep["w"].items()},
            "ignorados": prep["ignorados"], "avisos": list(prep["avisos"])}


def conferir_T(sistema: str, *Ts: float):
    a, b = SISTEMAS[sistema]["faixa_T"]
    for T in Ts:
        if not a <= T <= b:
            raise HTTPException(422, f"Temperatura {T:g} °C fora da faixa da base ({a}–{b} °C).")


@app.get("/saude")
def saude():
    return {"ok": True, "sistemas": {k: {"nome": s["nome"], "base": s["base"].capitalize(), "padrao_T": s["padrao_T"],
                                         "faixa_T": s["faixa_T"]} for k, s in SISTEMAS.items()}}


@app.post("/equilibrium")
async def equilibrio(p: PedidoEq):
    conferir_T(p.sistema, p.T)
    prep = preparar(p)

    async def fn():
        fs = (await calcular(prep, p, [p.T]))[p.T]
        if fs is None:
            raise HTTPException(500, f"O cálculo não convergiu em {p.T:g} °C. Tente alguns graus ao lado.")
        return {"T": p.T, "fases": formatar(fs)}

    return {**cabecalho(p, prep), **await com_cache("eq", prep, {"s": p.sistema, "g": p.grafita, "T": p.T}, fn)}


@app.post("/step")
async def step(p: PedidoStep):
    pad = SISTEMAS[p.sistema]["padrao_T"]
    Tmin, Tmax = p.Tmin if p.Tmin is not None else pad[0], p.Tmax if p.Tmax is not None else pad[1]
    conferir_T(p.sistema, Tmin, Tmax)
    if Tmax - Tmin < 20:
        raise HTTPException(422, "A faixa de temperatura precisa ter pelo menos 20 °C.")
    prep = preparar(p)

    async def varredura():
        pts = await varrer(prep, p, Tmin, Tmax)
        if len(pts) < 3:
            raise HTTPException(500, "O cálculo não convergiu para esta composição.")
        crit = criticas(p.sistema, pts, prep["w"].get("CR", 0))
        maior = max(b - a for (a, _), (b, _) in zip(pts, pts[1:]))
        return {"pontos": [{"T": T, "fases": formatar(f)} for T, f in pts], "criticas": crit,
                "estabilidade": estabilidade(pts), "maior_lacuna": maior,
                "n_aprox": sum(f.aprox for _, f in pts)}

    chave = {"s": p.sistema, "g": p.grafita, "a": Tmin, "b": Tmax, "h": p.passo}
    r = await com_cache("step", prep, chave, varredura)
    cab = cabecalho(p, prep)
    if r["maior_lacuna"] > 2.5 * p.passo:
        cab["avisos"].append(f"O solver não convergiu em um trecho de {r['maior_lacuna']:.0f} °C; as curvas ali são interpoladas.")

    if r["n_aprox"]:
        cab["avisos"].append(f"Em {r['n_aprox']} de {len(r['pontos'])} temperaturas um elemento-traço foi omitido para o cálculo convergir.")

    sch = None
    if p.scheil and r["criticas"].get("liquidus"):
        T0 = r["criticas"]["liquidus"] + 15

        async def fn():
            s = await no_pool(
                motor.scheil, p.sistema, prep["x"], prep["base"], T0, max(Tmin, T0 - 600), p.grafita)
            # motor.scheil devolve frações molares; as fases finais saem também em massa.
            return {**s, "fases": formatar(s["fases"]) if s["fases"] else [],
                    "nomes": {k: nome(k) for k in s["fases"]}}

        sch = await com_cache("scheil", prep, {"s": p.sistema, "g": p.grafita, "T0": T0}, fn)
    sol = r["criticas"].get("solidus")
    if sch and sol and sch["completo"] and sch["T_final"] > sol + 3:
        # Sem difusão no sólido, a solidificação nunca termina acima do solidus de equilíbrio.
        sch["completo"] = False
        cab["avisos"].append("A simulação de Scheil terminou acima do solidus de equilíbrio: desconsidere esse gráfico.")
    res = {**cab, **r, "scheil": sch}
    res["microestrutura"] = prever(p.sistema, res)
    return res


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8765, log_level="warning")
