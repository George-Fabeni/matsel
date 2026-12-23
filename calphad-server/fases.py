"""Catálogo: limites das bases, quais fases entram no equilíbrio e nomes em português."""

MASSA = {
    "AL": 26.9815, "B": 10.811, "C": 12.011, "CO": 58.9332, "CR": 51.9961, "CU": 63.546, "FE": 55.845,
    "HF": 178.49, "LA": 138.9055, "MG": 24.305, "MN": 54.938, "MO": 95.95, "N": 14.0067, "NB": 92.9064,
    "NI": 58.6934, "O": 15.9994, "P": 30.9738, "PD": 106.42, "S": 32.065, "SC": 44.9559, "SI": 28.0855,
    "TA": 180.948, "TI": 47.867, "V": 50.9415, "W": 183.84, "Y": 88.9059, "ZN": 65.38, "ZR": 91.224,
}

SISTEMAS = {
    "aco": {
        "nome": "Aços (mc_fe 2.062)", "arquivo": "mc_fe_v2062.tdb", "base": "FE",
        # H: a base só tem Fe-H; O, La, Y, Pd, Hf: fora do uso normal de ligas comerciais.
        "fora": {"H", "O", "LA", "Y", "PD", "HF"},
        "limites": {"AL": 3, "B": .5, "C": .5, "CO": 3, "CR": 25, "CU": 1, "MN": 25, "MO": 5, "N": 1, "NB": 1,
                    "NI": 26, "P": .05, "S": .1, "SI": 3.5, "TA": .5, "TI": .5, "V": .5, "W": 3},
        "faixa_T": (400, 1727), "padrao_T": (400, 1600),
    },
    "al": {
        "nome": "Alumínio (mc_al 2.037)", "arquivo": "mc_al_v2037.tdb", "base": "AL",
        "fora": set(),
        # A base é otimizada para x(Al) > 0,9; a verificação é feita em fração molar no motor.
        "limites": {},
        "faixa_T": (0, 1000), "padrao_T": (100, 700),
    },
}

# Fases que não entram no equilíbrio: auxiliares, duplicadas ou metaestáveis.
EXCLUIR = {
    "aco": {
        "H_BCC", "O1_GAS", "DIAMOND_A4",
        "EPS_CARB", "ETA_CARB", "FE24C10", "KSI_FE5C2",  # carbonetos de transição do revenido
        "ALN",          # usa-se ALN_EQU
        "CU2S",         # a base indica DIGENITE para equilíbrio
        "MU_PHASE_I",   # usa-se a descrição simplificada MU_PHASE
        "C15_LAVES",    # erro na base: L(FE,NI:MN,SI) = -9e6 J/mol torna a fase estável em qualquer T
        "PDFE_L12", "PDMN_AF", "PDMN_P", "PD2MN", "PD3MN", "PD5MN3", "PD6FE5MN2",
    },
    "al": {
        "FCCAL", "FCCMG", "FCCSI", "AL12MN", "AL_B_DP", "ALCRSI", "ALMG4ZN11", "ALMGZN_GP", "B_PRIME_L",
        "B_PRIME_H", "CL_CUMG0", "CL_CUMG1", "CL_FCC", "CL_MGX", "CL_SPL", "GP_MGZN", "GP_MAT", "ETA_P_ALMGZN",
        "L12AL3ZR", "MGSI_B_P", "MG5SI6_B_DP", "PRE_B_DP", "TH_DP_GPB", "THETA_PRIME", "U1_PHASE", "U2_PHASE",
        "Q_PHASE_L", "ALCU2", "ALCUZN_T",
        "TI17AL5SI14",  # erro na base: usa GHSERTI no lugar de GHSERSI
    },
}
# No alumínio, fases com prioridade <= 1 (ranking do editor da base) são de sistemas pobres em Al.
# Estas são exceções que interessam a ligas comerciais.
MANTER_AL = {"AL3NI", "HCP_ZN"}

# chave: (nome curto, grupo)
NOMES = {
    "LIQUID": ("Líquido", "liquido"),
    # aços
    "AUSTENITA": ("Austenita (γ)", "matriz"),
    "FERRITA": ("Ferrita (α/δ)", "matriz"),
    "ALFA_LINHA": ("Ferrita rica em Cr (α′)", "intermetalico"),
    "CEMENTITE": ("Cementita (M₃C)", "carboneto"),
    "GRAPHITE": ("Grafita", "carboneto"),
    "MX": ("Carbonitreto MX", "carboneto"),
    "M2X": ("Carboneto/nitreto M₂X", "carboneto"),
    "HCP_A3": ("Fase hc (ε)", "outro"),
    "CU_CFC": ("Cobre (cfc)", "outro"),
    "M7C3": ("Carboneto M₇C₃", "carboneto"),
    "M23C6": ("Carboneto M₂₃C₆", "carboneto"),
    "M6C": ("Carboneto M₆C", "carboneto"),
    "KSI_CARBIDE": ("Carboneto ξ (Mo-Cr-Fe)", "carboneto"),
    "M3C2": ("Carboneto M₃C₂", "carboneto"),
    "MOC_ETA": ("Carboneto MoC (η)", "carboneto"),
    "WC": ("Carboneto (W,Mo)C", "carboneto"),
    "K_CARB": ("Carboneto κ", "carboneto"),
    "MNS_Q": ("Sulfeto de manganês (MnS)", "inclusao"),
    "FES_P": ("Sulfeto de ferro (FeS)", "inclusao"),
    "PYRR": ("Pirrotita (Fe,Cu)S", "inclusao"),
    "TI4C2S2": ("Carbossulfeto Ti₄C₂S₂", "inclusao"),
    "TIS": ("Sulfeto TiS", "inclusao"),
    "DIGENITE": ("Sulfeto de cobre", "inclusao"),
    "M3P": ("Fosfeto M₃P", "inclusao"),
    "M2P": ("Fosfeto M₂P", "inclusao"),
    "ALN_EQU": ("Nitreto AlN", "carboneto"),
    "ZET": ("Fase Z (Cr,Nb)N", "carboneto"),
    "PI_PHASE": ("Nitreto π", "carboneto"),
    "BN_HP4": ("Nitreto BN", "carboneto"),
    "M2B": ("Boreto M₂B", "carboneto"),
    "SIGMA": ("Fase σ", "intermetalico"),
    "CHI_A12": ("Fase χ", "intermetalico"),
    "LAVES_PHASE": ("Fase de Laves", "intermetalico"),
    "MU_PHASE": ("Fase μ", "intermetalico"),
    "G_PHASE": ("Fase G", "intermetalico"),
    "R_PHASE": ("Fase R", "intermetalico"),
    "ETA": ("Ni₃Ti (η)", "intermetalico"),
    "GAMMA_PRIME": ("γ′ Ni₃(Al,Ti)", "intermetalico"),
    # alumínio
    "AL_CFC": ("Matriz Al (α)", "matriz"),
    "SI_DIAMOND_A4": ("Silício", "outro"),
    "MG2SI_B": ("Mg₂Si (β)", "endurecedora"),
    "THETA_AL2CU": ("Al₂Cu (θ)", "endurecedora"),
    "S_PHASE": ("Al₂CuMg (S)", "endurecedora"),
    "Q_PHASE_H": ("Fase Q (AlCuMgSi)", "endurecedora"),
    "LC14_ZN2MG": ("MgZn₂ (η)", "endurecedora"),
    "MGALCUZN_T": ("Fase T (AlCuMgZn)", "endurecedora"),
    "BETA_AL3MG2": ("Al₃Mg₂ (β)", "endurecedora"),
    "HCP_ZN": ("Zinco (hc)", "outro"),
    "ALCRFEMNSI_A": ("α-Al(Fe,Mn,Cr)Si", "intermetalico"),
    "AL8FEMNSI2": ("α-AlFeMnSi", "intermetalico"),
    "ALFEMNSI_B": ("β-Al(Fe,Mn)Si hexagonal", "intermetalico"),
    "ALFESI_T5": ("α-AlFeSi", "intermetalico"),
    "ALFESI_T6": ("β-AlFeSi (Al₅FeSi)", "intermetalico"),
    "PI_ALFEMGSI": ("π-AlFeMgSi", "intermetalico"),
    "AL13FE4": ("Al₁₃Fe₄", "intermetalico"),
    "AL6MN": ("Al₆Mn", "intermetalico"),
    "AL7CU2FE": ("Al₇Cu₂Fe", "intermetalico"),
    "AL23CUFE4": ("Al₂₃CuFe₄", "intermetalico"),
    "ALCUMN_T1": ("Al₂₀Cu₂Mn₃ (T)", "intermetalico"),
    "AL11CR2": ("Al₁₁Cr₂", "intermetalico"),
    "AL13CR2": ("Al₇Cr", "intermetalico"),
    "AL18CR2MG3": ("Al₁₈Cr₂Mg₃ (E)", "intermetalico"),
    "ALCRCU_TAU": ("τ-AlCrCu", "intermetalico"),
    "TIALSI_TAU": ("Ti(Al,Si)₂", "intermetalico"),
    "AL3TI_L": ("Al₃Ti", "intermetalico"),
    "AL3TI_H": ("Al₃Ti (alta T)", "intermetalico"),
    "AL3ZR": ("Al₃Zr", "intermetalico"),
    "AL3NI": ("Al₃Ni", "intermetalico"),
    "ALFENI_T1": ("Al₉FeNi", "intermetalico"),
}


def nome(chave: str) -> str:
    return NOMES.get(chave, (chave.replace("_", " "), ""))[0]


def grupo(chave: str) -> str:
    return NOMES.get(chave, ("", "outro"))[1]


def classificar(sistema: str, fase: str, x: dict[str, float]) -> str:
    """Separa conjuntos de composição da mesma fase da base (ex.: FCC_A1 = austenita ou MX)."""
    inter = x.get("C", 0) + x.get("N", 0)
    if sistema == "aco":
        if fase == "FCC_A1":
            if inter > 0.25:
                return "MX"
            return "CU_CFC" if x.get("CU", 0) > 0.5 else "AUSTENITA"
        if fase == "BCC_A2":
            return "ALFA_LINHA" if x.get("CR", 0) > 0.6 else "FERRITA"
        if fase == "HCP_A3" and inter > 0.15:
            return "M2X"
    elif fase == "FCC_A1":
        return "AL_CFC" if x.get("AL", 0) > 0.5 else fase
    return fase
