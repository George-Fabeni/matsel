"""Previsão qualitativa de microestrutura por regras, a partir do equilíbrio calculado.

Não há cinética aqui: nada de curvas TTT/CCT, temperabilidade, tamanho de grão ou tempo.
"""
from __future__ import annotations

import math

CARBONETOS = {"CEMENTITE", "M7C3", "M23C6", "M6C", "KSI_CARBIDE", "M3C2", "MOC_ETA", "WC", "M2X", "GRAPHITE"}


def _f(p: dict, *chaves: str) -> float:
    return sum(f["massa"] for f in p["fases"] if f["fase"] in chaves)


def _comp(p: dict, chave: str) -> dict:
    return next((f["comp"] for f in p["fases"] if f["fase"] == chave), {})


def _perto(pts: list[dict], T: float) -> dict:
    return min(pts, key=lambda p: abs(p["T"] - T))


def _pct(v: float) -> str:
    return (f"{v:.0f}" if v >= 10 else f"{v:.1f}" if v >= 0.1 else "< 0,1").replace(".", ",") + " %"


def ms_andrews(c: dict) -> float:
    """Andrews (1965), forma linear, °C e % em massa."""
    g = lambda e: c.get(e, 0.0)  # noqa: E731
    return 539 - 423 * g("C") - 30.4 * g("Mn") - 17.7 * g("Ni") - 12.1 * g("Cr") - 7.5 * g("Mo")


def ms_eichelman(c: dict) -> float:
    """Eichelman e Hull (1953), para inoxidáveis austeníticos."""
    g = lambda e: c.get(e, 0.0)  # noqa: E731
    return 1302 - 42 * g("Cr") - 61 * g("Ni") - 33 * g("Mn") - 28 * g("Si") - 1667 * (g("C") + g("N"))


def martensita(ms: float, T: float = 25) -> float:
    """Koistinen-Marburger: fração da austenita que vira martensita ao resfriar até T."""
    return 0.0 if ms <= T else 1 - math.exp(-0.011 * (ms - T))


def _tempera(pts, T, w, inox=False) -> dict:
    p = _perto(pts, T)
    aus = _comp(p, "AUSTENITA")
    f_aus, f_fer = _f(p, "AUSTENITA"), _f(p, "FERRITA")
    f_carb = _f(p, *CARBONETOS, "MX")
    # A composição da austenita decide a equação: em duplex, Ni, Mn e N se concentram nela.
    estab = aus.get("Ni", 0) + aus.get("Mn", 0) + 30 * aus.get("N", 0)
    eh = inox and aus.get("Cr", 0) >= 15 and estab >= 4
    ms = ms_eichelman(aus) if eh else ms_andrews(aus)
    fm = martensita(ms)
    itens = [{"nome": "Martensita", "pct": f_aus * fm}, {"nome": "Austenita" if inox else "Austenita retida", "pct": f_aus * (1 - fm)},
             {"nome": "Ferrita", "pct": f_fer}, {"nome": "Carbonetos não dissolvidos", "pct": f_carb}]
    fora = not eh and (aus.get("C", 0) > 0.6 or aus.get("Mn", 0) > 4.9 or aus.get("Cr", 0) > 5 or aus.get("Ni", 0) > 5
                       or aus.get("Mo", 0) > 5.4)
    return {"T_aust": p["T"], "ms": round(ms), "modelo_ms": "Eichelman-Hull" if eh else "Andrews", "ms_fora_faixa": fora,
            "C_austenita": aus.get("C", 0.0), "itens": [i for i in itens if i["pct"] >= 0.05]}


def _aco(r: dict) -> dict:
    pts, w, crit = r["pontos"], r["composicao"], r["criticas"]
    notas: list[str] = []
    C, Cr = w.get("C", 0), w.get("Cr", 0)
    ae1, ae3 = crit.get("ae1"), crit.get("ae3")
    sol = crit.get("solidus") or 1400
    out: dict = {"notas": notas}

    # Inoxidável só se sobra Cr na matriz: em aços como o D2, boa parte do Cr está nos carbonetos.
    p_sol = _perto(pts, min(1050, sol - 20))
    f_mat = {k: _f(p_sol, k) for k in ("AUSTENITA", "FERRITA")}
    cr_mat = sum(f * _comp(p_sol, k).get("Cr", 0) for k, f in f_mat.items()) / (sum(f_mat.values()) or 1)
    if Cr >= 10.5 and cr_mat >= 10.5:
        out["tipo"] = "inox"
        q = _tempera(pts, min(1050, sol - 20), w, inox=True)
        out["tempera"] = q
        d = {i["nome"]: i["pct"] for i in q["itens"]}
        fer, mart, aus = d.get("Ferrita", 0), d.get("Martensita", 0), d.get("Austenita", 0)
        if fer > 85:
            cls = "ferrítica"
        elif aus > 85:
            cls = "austenítica"
        elif fer >= 20 and aus >= 20:
            cls = "duplex (ferrita + austenita)"
        elif mart > 50:
            cls = "martensítica"
        else:
            cls = "mista"
        out["resumo"] = f"Inoxidável: após solubilização ou austenitização a ~{q['T_aust']:.0f} °C e resfriamento rápido, estrutura {cls}."
        sens = [e for e in r["estabilidade"] if e["fase"] in ("SIGMA", "CHI_A12", "M23C6", "ALFA_LINHA", "LAVES_PHASE") and e["max_molar"] > 0.1]
        if sens:
            notas.append("Fases que podem surgir com exposição longa: " + "; ".join(
                f"{e['nome']}" + (f" (abaixo de {e['ate']:.0f} °C)" if e["ate"] else "") for e in sens) + ".")
        return out

    if Cr >= 10.5:
        notas.append(f"Tem {Cr:.3g} % de Cr, mas só {cr_mat:.2g} % na matriz a ~{p_sol['T']:.0f} °C: o resto está em carbonetos, então não é inoxidável.".replace(".", ",", 2))

    if C > 2 and Cr < 10:
        out["tipo"] = "ferro fundido"
        graf = any(_f(p, "GRAPHITE") > 0 for p in pts)
        out["resumo"] = ("Ferro fundido com grafita (sistema estável)." if graf
                         else "Ferro fundido no sistema metaestável: estrutura branca, com ledeburita e cementita.")
        p = _perto(pts, (ae1 or 740) + 15)
        out["lento"] = {"T_ref": p["T"], "itens": [i for i in [
            {"nome": "Austenita (vira perlita ou ferrita + grafita)", "pct": _f(p, "AUSTENITA")},
            {"nome": "Grafita", "pct": _f(p, "GRAPHITE")},
            {"nome": "Cementita e outros carbonetos", "pct": _f(p, *(CARBONETOS - {"GRAPHITE"}))},
            {"nome": "Ferrita", "pct": _f(p, "FERRITA")}] if i["pct"] >= 0.05]}
        notas.append("O teor de C está muito acima da faixa da base (0,5 %): use só como tendência.")
        return out

    if ae1 is None:
        out["tipo"] = "sem transformação"
        estavel = "austenita" if _f(pts[0], "AUSTENITA") > 50 else "ferrita"
        out["resumo"] = f"Sem Ae₁ na faixa calculada: a matriz de {estavel} é estável em toda a faixa baixa de temperatura."
        out["tempera"] = _tempera(pts, 1000, w)
        return out

    out["tipo"] = "carbono ou baixa liga" if sum(v for k, v in w.items() if k not in ("Fe", "C")) < 8 else "alta liga"

    alta = out["tipo"] == "alta liga"
    # Regra da alavanca no fim do campo α + γ + carboneto: a austenita que sobra vira perlita.
    acima = [p for p in pts if p["T"] > ae1 and p["T"] < sol]
    ref = next((p for p in acima if _f(p, *CARBONETOS) < 0.02 or _f(p, "FERRITA") < 0.02), acima[0])
    fer, carb, aus = _f(ref, "FERRITA"), _f(ref, *CARBONETOS), _f(ref, "AUSTENITA")
    out["lento"] = {"T_ref": ref["T"], "itens": [i for i in [
        {"nome": "Ferrita proeutetoide", "pct": fer}, {"nome": "Perlita" if not alta else "Matriz transformada (ferrita + carbonetos finos)", "pct": aus},
        {"nome": "Carboneto proeutetoide" if not alta else "Carbonetos primários e secundários", "pct": carb},
    ] if i["pct"] >= 0.05]}
    p0 = _perto(pts, ae1 - 15)
    out["lento"]["ferrita_total"] = _f(p0, "FERRITA")
    out["lento"]["carboneto_total"] = _f(p0, *CARBONETOS)

    if carb < 0.02 and fer >= 2:
        tipo, T = "hipoeutetoide", (ae3 or ae1 + 60) + 40
    elif carb >= 0.02 and fer < 2 and carb > 0.3:
        tipo, T = "hipereutetoide", ae1 + 50
    else:
        tipo, T = "próximo do eutetoide", (ae3 or ae1 + 10) + 40
    if out["tipo"] == "alta liga":
        T = max(T, 1000)
    out["tempera"] = _tempera(pts, min(T, sol - 30), w)
    if C < 0.02:
        out["resumo"] = "Aço de carbono muito baixo: praticamente só ferrita."
    else:
        out["resumo"] = f"Aço {'de alta liga' if alta else tipo}: em resfriamento lento, " + " + ".join(
            f"{i['nome'].lower()} ({_pct(i['pct'])})" for i in out["lento"]["itens"]) + "."

    liga = Cr + w.get("Mo", 0) * 2 + w.get("Ni", 0) * 0.5 + max(0, w.get("Mn", 0) - 0.9)
    if liga > 0.8 and out["tipo"] != "alta liga":
        notas.append("Os elementos de liga atrasam a perlita: ao ar, é provável aparecer bainita, que o equilíbrio não prevê.")
    elif liga <= 0.8 and C >= 0.02:
        notas.append("Pouca liga, baixa temperabilidade: martensita só em seções finas ou têmpera severa em água.")
    return out


SEQUENCIA = {
    "MG2SI_B": "zonas GP → β″ → β′ → β (Mg₂Si)", "THETA_AL2CU": "zonas GP → θ″ → θ′ → θ (Al₂Cu)",
    "S_PHASE": "zonas GPB → S′ → S (Al₂CuMg)", "Q_PHASE_H": "zonas GP → β″/L → Q′ → Q",
    "LC14_ZN2MG": "zonas GP → η′ → η (MgZn₂)", "MGALCUZN_T": "zonas GP → η′/T′ → T",
    "BETA_AL3MG2": "β″ → β′ → β (Al₃Mg₂), com pouco endurecimento",
}


def _al(r: dict) -> dict:
    pts, crit = r["pontos"], r["criticas"]
    sol = crit.get("solidus") or 550
    est = {e["fase"]: e for e in r["estabilidade"]}
    notas: list[str] = []
    env = _perto([p for p in pts if p["T"] < sol] or pts, 175)
    solidos = [p for p in pts if p["T"] <= sol - 10] or [pts[0]]

    # Solubilização: menor fração de fases endurecedoras possível sem chegar ao solidus.
    end = set(SEQUENCIA)
    melhor = min(_f(p, *end) for p in solidos)
    ini = next(p for p in solidos if _f(p, *end) <= melhor + 0.2)
    fases = []
    for k in end & set(est):
        f_env, f_sol = _f(env, k), _f(ini, k)
        if f_env < 0.05:
            continue
        fases.append({"fase": k, "nome": est[k]["nome"], "pct_envelhecido": f_env, "pct_solubilizado": f_sol,
                      "solvus": est[k]["ate"], "sequencia": SEQUENCIA[k]})
    fases.sort(key=lambda f: -f["pct_envelhecido"])
    inter = [{"nome": f["nome"], "pct": f["massa"]} for f in ini["fases"]
             if f["fase"] not in end and f["fase"] not in ("AL_CFC", "LIQUID") and f["massa"] >= 0.02]
    potencial = sum(max(0, f["pct_envelhecido"] - f["pct_solubilizado"]) for f in fases)
    trat = [f for f in fases if f["fase"] != "BETA_AL3MG2"]
    pot_trat = sum(max(0, f["pct_envelhecido"] - f["pct_solubilizado"]) for f in trat)

    if pot_trat >= 0.4:
        resumo = (f"Liga tratável termicamente: até {_pct(pot_trat)} em massa de fases endurecedoras pode ser dissolvido "
                  f"e reprecipitado ({', '.join(f['nome'] for f in trat[:3])}).")
    elif potencial >= 0.6:
        resumo = "Liga endurecida por solução sólida (Mg) e encruamento; a fase β (Al₃Mg₂) que pode precipitar é indesejada."
    else:
        resumo = "Liga com pouca fase endurecedora dissolvível: resistência vem de solução sólida, encruamento ou dispersoides."
    si = next((f for f in ((r.get("scheil") or {}).get("fases") or []) if f["fase"] == "SI_DIAMOND_A4"), None)
    if si and si["massa"] > 2:
        resumo += f" Na fundição, {_pct(si['massa'])} de silício eutético (Scheil)."
    if inter:
        notas.append("As partículas com Fe, Mn e Cr não se dissolvem na solubilização: ficam como intermetálicos e dispersoides.")
    if fases:
        notas.append("O envelhecimento real (T4, T6) para nas fases metaestáveis da sequência; o equilíbrio mostra só a fase final.")
    sch = r.get("scheil")
    if sch and sch["completo"] and crit.get("solidus") and sch["T_final"] < crit["solidus"] - 5:
        notas.append(f"Em material bruto de fusão, a segregação baixa o início de fusão para ~{sch['T_final']:.0f} °C (Scheil): homogeneíze antes de solubilizar.")
    return {"tipo": "aluminio", "resumo": resumo, "notas": notas, "T_envelhecimento": env["T"],
            "solubilizacao": {"de": ini["T"], "ate": round(sol - 10)} if pot_trat >= 0.4 else None,
            "endurecedoras": fases, "insoluveis": inter}


def prever(sistema: str, r: dict) -> dict:
    return _aco(r) if sistema == "aco" else _al(r)
