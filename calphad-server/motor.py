"""Cálculo de equilíbrio com pycalphad. Este módulo roda dentro dos processos do pool."""
from __future__ import annotations

import re
import warnings
from pathlib import Path

import numpy as np

warnings.filterwarnings("ignore")

from pycalphad import equilibrium, variables as v  # noqa: E402
from pycalphad.codegen.phase_record_factory import PhaseRecordFactory  # noqa: E402
from pycalphad.core.utils import filter_phases, instantiate_models  # noqa: E402

import tdb_matcalc  # noqa: E402
from fases import EXCLUIR, MANTER_AL, MASSA, SISTEMAS, classificar  # noqa: E402

DB_DIR = Path(__file__).parent / "db"
_DBS: dict[str, tdb_matcalc.LoadedDb] = {}
_CTX: dict[tuple, tuple] = {}
LOTE = 4  # temperaturas por chamada


def base(sistema: str) -> tdb_matcalc.LoadedDb:
    if sistema not in _DBS:
        _DBS[sistema] = tdb_matcalc.load(DB_DIR / SISTEMAS[sistema]["arquivo"])
    return _DBS[sistema]


def aquecer() -> bool:
    for s in SISTEMAS:
        base(s)
    return True


def prioridade(sistema: str) -> dict[str, int]:
    txt = (DB_DIR / SISTEMAS[sistema]["arquivo"]).read_text(encoding="latin-1")
    return {m[0].upper(): int(m[1]) for m in re.findall(r"^\s*PHASE\s+(\S+)[^!]*?>>\s*(\d)\s*!", txt, re.M)}


class Fases(dict):
    """Resultado em uma temperatura. aprox=True: um elemento-traço foi omitido para convergir."""
    aprox = False
    gm = 0.0  # energia de Gibbs molar, para comparar amostragens


def contexto(sistema: str, elems: tuple[str, ...], grafita: bool):
    """Fases, modelos e funções compiladas; reaproveitados entre chamadas com os mesmos elementos."""
    key = (sistema, elems, grafita)
    if key not in _CTX:
        if len(_CTX) > 6:
            _CTX.pop(next(iter(_CTX)))
        db = base(sistema).db
        comps = [*elems, "VA"]
        fora = set(EXCLUIR[sistema])
        if sistema == "aco" and not grafita:
            fora.add("GRAPHITE")
        if sistema == "aco" and "TI" not in elems:
            fora.add("GAMMA_PRIME")  # sem Ti, só restaria a ordem FeNi3, que não ocorre na prática
        if sistema == "al":
            fora |= {p for p, n in prioridade("al").items() if n <= 1} - MANTER_AL
        phases = [p for p in filter_phases(db, [v.Species(c) for c in comps]) if p not in fora]
        models = instantiate_models(db, comps, phases)
        prf = PhaseRecordFactory(db, comps, [v.N, v.P, v.T], models)
        _CTX[key] = (db, comps, phases, models, prf)
    return _CTX[key]


def massa_para_molar(w: dict[str, float]) -> dict[str, float]:
    n = {k: x / MASSA[k] for k, x in w.items()}
    t = sum(n.values())
    return {k: x / t for k, x in n.items()}


def molar_para_massa(x: dict[str, float]) -> dict[str, float]:
    m = {k: a * MASSA[k] for k, a in x.items()}
    t = sum(m.values())
    return {k: 100 * a / t for k, a in m.items()}


def _resolver(sistema, x, base_el, Ts_K, grafita, pdens=20):
    if len(Ts_K) > LOTE:  # a malha de pontos é por temperatura: lotes pequenos limitam a memória
        return [r for i in range(0, len(Ts_K), LOTE) for r in _resolver(sistema, x, base_el, Ts_K[i:i + LOTE], grafita, pdens)]
    elems = tuple(sorted(x))
    db, comps, phases, models, prf = contexto(sistema, elems, grafita)
    cond = {v.P: 101325, v.N: 1, v.T: np.asarray(Ts_K, float)}
    cond.update({v.X(k): a for k, a in x.items() if k != base_el})
    eq = equilibrium(db, comps, phases, cond, model=models, phase_records=prf, calc_opts={"pdens": pdens})
    order = [str(c) for c in eq.component.values]
    Phase = eq.Phase.values.reshape(len(Ts_K), -1)
    NP = eq.NP.values.reshape(len(Ts_K), -1)
    GM = eq.GM.values.reshape(len(Ts_K))
    X = eq.X.values.reshape(len(Ts_K), NP.shape[1], len(order))
    out = []
    for i in range(len(Ts_K)):
        fs, total = Fases(), 0.0
        for j, nome in enumerate(Phase[i]):
            n = NP[i, j]
            if not nome or not np.isfinite(n) or n < 1e-7:
                continue
            total += n
            xf = {c: float(X[i, j, k]) for k, c in enumerate(order)}
            chave = classificar(sistema, str(nome), xf)
            if chave in fs:  # dois vértices da mesma fase: soma ponderada
                a = fs[chave]
                s = a["n"] + n
                a["x"] = {c: (a["x"][c] * a["n"] + xf[c] * n) / s for c in xf}
                a["n"] = s
            else:
                fs[chave] = {"n": float(n), "x": xf}
        fs.gm = float(GM[i])
        out.append(fs if abs(total - 1) < 1e-3 and np.isfinite(fs.gm) else None)
    return out


def _tentar(sistema, x, base_el, Ts_C, grafita, rapido=False) -> list[dict | None]:
    """Duas amostragens independentes; em cada temperatura vale a de menor energia.

    O padrão do pycalphad (pdens=60) usa ~1,7 milhão de pontos por temperatura com 8 elementos: gasta
    memória demais e não é mais confiável que comparar duas malhas menores.
    """
    Ts = [t + 273.15 for t in Ts_C]
    res = _resolver(sistema, x, base_el, Ts, grafita, 20)
    for i, b in enumerate([] if rapido else _resolver(sistema, x, base_el, Ts, grafita, 11)):
        if b is not None and (res[i] is None or b.gm < res[i].gm - 1e-3):
            res[i] = b
    for i in range(len(res)):
        for dT, pdens in ((0, 11), (0.15, 20), (-0.2, 35), (0.4, 60)):
            if res[i] is not None:
                break
            res[i] = _resolver(sistema, x, base_el, [Ts_C[i] + 273.15 + dT], grafita, pdens)[0]
    return res


def _com_mns(x, base_el, Ts_C, grafita, rapido=False) -> list[dict | None]:
    """Aços: fixa todo o S como MnS e resolve o resto sem S.

    A solubilidade do S no ferro sólido é desprezível, e o MnS quase estequiométrico em fração
    muito pequena é o que mais faz o solver falhar.
    """
    s = x["S"]
    resto = {k: a for k, a in x.items() if k != "S"}
    resto["MN"] -= s
    tot = sum(resto.values())  # = 1 - 2s
    res = _tentar("aco", {k: a / tot for k, a in resto.items()}, base_el, Ts_C, grafita, rapido)
    for fs in res:
        if fs is None:
            continue
        for f in fs.values():
            f["n"] *= tot
            f["x"]["S"] = 0.0
        fs["MNS_Q"] = {"n": 2 * s, "x": {**{k: 0.0 for k in x}, "MN": 0.5, "S": 0.5}}
    return res


def pontos(sistema: str, x: dict, base_el: str, Ts_C: list[float], grafita: bool, rapido: bool = False) -> list[dict | None]:
    """Equilíbrio em várias temperaturas. Onde o solver falha, tenta outra amostragem."""
    mns = sistema == "aco" and x.get("S", 0) > 0 and x.get("MN", 0) > 2 * x["S"]
    res: list[dict | None] = [None] * len(Ts_C)
    # Com Ti, o S pode formar carbossulfeto: aí o cálculo completo vem primeiro.
    direto = [i for i, t in enumerate(Ts_C) if mns and t <= 1250 and not x.get("TI")]
    if direto:
        for i, r in zip(direto, _com_mns(x, base_el, [Ts_C[i] for i in direto], grafita, rapido)):
            res[i] = r
    falta = [i for i, r in enumerate(res) if r is None]
    if falta:
        for i, r in zip(falta, _tentar(sistema, x, base_el, [Ts_C[i] for i in falta], grafita, rapido)):
            res[i] = r
    falta = [i for i, r in enumerate(res) if r is None and i not in direto and Ts_C[i] <= 1300]
    if mns and falta:
        for i, r in zip(falta, _com_mns(x, base_el, [Ts_C[i] for i in falta], grafita, rapido)):
            res[i] = r
    # Último recurso: omite o elemento de menor teor, se for traço.
    falta = [i for i, r in enumerate(res) if r is None]
    menor = min((k for k in x if k != base_el), key=x.get)
    if falta and len(x) > 2 and x[menor] < 2.5e-3:
        y = {k: a for k, a in x.items() if k != menor}
        tot = sum(y.values())
        for i, r in zip(falta, pontos(sistema, {k: a / tot for k, a in y.items()}, base_el, [Ts_C[i] for i in falta], grafita, rapido)):
            if r is not None:
                r.aprox = True
                for f in r.values():
                    f["x"].setdefault(menor, 0.0)
            res[i] = r
    return res


def scheil(sistema: str, x: dict, base_el: str, T0: float, Tmin: float, grafita: bool, passo: float = 2.5) -> dict:
    """Scheil-Gulliver: líquido homogêneo, sem difusão no sólido. Frações molares acumuladas.

    O passo de temperatura se ajusta para solidificar de 4 a 10 % do líquido restante por vez.
    """
    liq, fl, T = dict(x), 1.0, T0
    acum: dict[str, float] = {}
    comp: dict[str, dict[str, float]] = {}
    curva = [{"T": T0, "fs": 0.0, "fases": {}}]
    completo, falhas, h = False, 0, passo

    def somar(fs: dict, total: float):
        soma = sum(f["n"] for k, f in fs.items() if k != "LIQUID")
        for k, f in fs.items():
            if k == "LIQUID":
                continue
            d = total * f["n"] / soma
            a = acum.get(k, 0.0)
            c = comp.setdefault(k, {})
            for el, xe in f["x"].items():
                c[el] = (c.get(el, 0) * a + xe * d) / (a + d)
            acum[k] = a + d

    while T > Tmin:
        fs = pontos(sistema, liq, base_el, [T], grafita, True)[0]
        if fs is None:
            falhas += 1
            if falhas > 8:
                break
            T -= h
            continue
        falhas = 0
        if "LIQUID" not in fs:
            # A amostragem rápida às vezes perde o líquido: só vale se o cálculo completo confirmar.
            fs = pontos(sistema, liq, base_el, [T], grafita)[0] or fs
        if "LIQUID" not in fs:
            if h > 0.3:  # passou do fim da solidificação: volta e refina
                T += h
                h /= 3
                T -= h
                continue
            somar(fs, fl)  # reação final (eutética): o líquido restante solidifica
            fl, completo = 0.0, True
        else:
            n = fs["LIQUID"]["n"]
            if 1 - n > 0.15 and h > 0.3:  # passo grande demais: refaz com a metade
                T += h
                h /= 2
                T -= h
                continue
            if 1 - n > 0.1:
                h = max(0.2, h * 0.6)
            elif 1 - n < 0.04:
                h = min(10.0, h * 1.5)
            if n < 1 - 1e-9:
                somar(fs, fl * (1 - n))
            fl *= n
            liq = {k: max(a, 1e-9) for k, a in fs["LIQUID"]["x"].items()}
            s = sum(liq.values())
            liq = {k: a / s for k, a in liq.items()}
        curva.append({"T": round(T, 2), "fs": 1 - fl, "fases": dict(acum)})
        if completo:
            break
        if fl < (0.01 if sistema == "aco" else 0.002):
            # O resto (S e P muito segregados nos aços) só acrescenta uma cauda sem utilidade.
            completo = True
            break
        T -= h
    completo = completo or fl < 0.01
    return {"curva": curva, "completo": completo, "liquido_restante": fl,
            "T_final": curva[-1]["T"], "fases": {k: {"n": a, "x": comp[k]} for k, a in acum.items()}}
