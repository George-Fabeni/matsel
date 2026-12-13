// Catálogo de índices de desempenho (método de Ashby).
// Cada caso = componente + restrição + variável livre → parte "material" do índice.
// O objetivo (massa, custo, CO₂…) entra como denominador.
// Para acrescentar casos novos, basta adicionar entradas aqui.

export type ObjectiveKey = 'mass' | 'cost' | 'co2' | 'energy' | 'volume'

export const objectives: Record<ObjectiveKey, { label: string; expr: string; hint: string }> = {
  mass: { label: 'Massa', expr: 'rho', hint: 'componente mais leve' },
  cost: { label: 'Custo', expr: 'Cm*rho', hint: 'componente mais barato' },
  co2: { label: 'Pegada de CO₂', expr: 'CO2*rho', hint: 'menor CO₂ na produção do material' },
  energy: { label: 'Energia incorporada', expr: 'Hm*rho', hint: 'menor energia na produção do material' },
  volume: { label: 'Volume (tamanho)', expr: '', hint: 'componente mais compacto' },
}

export interface IndexCase {
  id: string
  constraint: string
  freeVar: string
  /** Parte do índice que depende do material, a maximizar (ex.: "E^(1/2)"). */
  num: string
  /** Propriedade a usar no eixo Y do gráfico sugerido. */
  chartY: string
  objectives: ObjectiveKey[]
  derivation: string[]
}

export interface ComponentDef {
  id: string
  label: string
  desc: string
  icon: string
  category: 'Mecânico' | 'Térmico' | 'Elétrico'
  cases: IndexCase[]
}

const STRUCT: ObjectiveKey[] = ['mass', 'cost', 'co2', 'energy', 'volume']

export const components: ComponentDef[] = [
  {
    id: 'tie', label: 'Tirante em tração', desc: 'cabos, barras, tirantes', icon: 'tie', category: 'Mecânico',
    cases: [
      { id: 'tie-stiff', constraint: 'Rigidez', freeVar: 'Área da seção', num: 'E', chartY: 'E', objectives: STRUCT,
        derivation: ['m = A·L·ρ', 'S = E·A/L  →  A = S·L/E', 'm = S·L²·(ρ/E)'] },
      { id: 'tie-str', constraint: 'Resistência', freeVar: 'Área da seção', num: 'sy', chartY: 'sy', objectives: STRUCT,
        derivation: ['m = A·L·ρ', 'F/A = σy  →  A = F/σy', 'm = F·L·(ρ/σy)'] },
    ],
  },
  {
    id: 'beam', label: 'Viga em flexão', desc: 'quadros, longarinas', icon: 'beam', category: 'Mecânico',
    cases: [
      { id: 'beam-stiff-area', constraint: 'Rigidez', freeVar: 'Área da seção (forma fixa)', num: 'E^(1/2)', chartY: 'E', objectives: STRUCT,
        derivation: ['m = A·L·ρ', 'S = C·E·I/L³, com I = A²/12', 'm = (12·S/C)^½·L^(5/2)·(ρ/E^½)'] },
      { id: 'beam-str-area', constraint: 'Resistência', freeVar: 'Área da seção (forma fixa)', num: 'sy^(2/3)', chartY: 'sy', objectives: STRUCT,
        derivation: ['m = A·L·ρ', 'M_f = Z·σy, com Z ∝ A^(3/2)', 'm ∝ M_f^(2/3)·L·(ρ/σy^(2/3))'] },
      { id: 'beam-stiff-h', constraint: 'Rigidez', freeVar: 'Altura (largura fixa)', num: 'E^(1/3)', chartY: 'E', objectives: STRUCT,
        derivation: ['m = b·h·L·ρ', 'S = C·E·b·h³/(12·L³)', 'm ∝ (S/b)^(1/3)·L²·b·(ρ/E^(1/3))'] },
      { id: 'beam-str-h', constraint: 'Resistência', freeVar: 'Altura (largura fixa)', num: 'sy^(1/2)', chartY: 'sy', objectives: STRUCT,
        derivation: ['m = b·h·L·ρ', 'M_f = σy·b·h²/6', 'm ∝ (M_f·b)^½·L·(ρ/σy^½)'] },
    ],
  },
  {
    id: 'panel', label: 'Painel em flexão', desc: 'chapas, tampas, pisos', icon: 'panel', category: 'Mecânico',
    cases: [
      { id: 'panel-stiff', constraint: 'Rigidez', freeVar: 'Espessura', num: 'E^(1/3)', chartY: 'E', objectives: STRUCT,
        derivation: ['m = b·t·L·ρ', 'S = C·E·b·t³/(12·L³)', 'm ∝ (S/C)^(1/3)·b^(2/3)·L²·(ρ/E^(1/3))'] },
      { id: 'panel-str', constraint: 'Resistência', freeVar: 'Espessura', num: 'sy^(1/2)', chartY: 'sy', objectives: STRUCT,
        derivation: ['m = b·t·L·ρ', 'M_f = σy·b·t²/6', 'm ∝ (6·M_f)^½·b^½·L·(ρ/σy^½)'] },
    ],
  },
  {
    id: 'column', label: 'Coluna em compressão', desc: 'pilares, hastes, escoras', icon: 'column', category: 'Mecânico',
    cases: [
      { id: 'col-buck', constraint: 'Flambagem', freeVar: 'Área da seção (forma fixa)', num: 'E^(1/2)', chartY: 'E', objectives: STRUCT,
        derivation: ['m = A·L·ρ', 'F_crit = n²·π²·E·I/L², com I = A²/(4π)', 'm ∝ F^½·L²·(ρ/E^½)'] },
      { id: 'col-crush', constraint: 'Esmagamento', freeVar: 'Área da seção', num: 'sc', chartY: 'sc', objectives: STRUCT,
        derivation: ['m = A·L·ρ', 'F/A = σc', 'm = F·L·(ρ/σc)'] },
    ],
  },
  {
    id: 'plate-comp', label: 'Painel em compressão', desc: 'chapas sob flambagem', icon: 'panel', category: 'Mecânico',
    cases: [
      { id: 'pcomp-buck', constraint: 'Flambagem', freeVar: 'Espessura', num: 'E^(1/3)', chartY: 'E', objectives: STRUCT,
        derivation: ['m = b·t·L·ρ', 'F_crit ∝ E·b·t³/L²', 'm ∝ F^(1/3)·b^(2/3)·L^(5/3)·(ρ/E^(1/3))'] },
    ],
  },
  {
    id: 'shaft', label: 'Eixo em torção', desc: 'árvores de transmissão', icon: 'shaft', category: 'Mecânico',
    cases: [
      { id: 'shaft-stiff', constraint: 'Rigidez torcional', freeVar: 'Área da seção (forma fixa)', num: 'G^(1/2)', chartY: 'G', objectives: STRUCT,
        derivation: ['m = A·L·ρ', 'S_t = G·J/L, com J ∝ A²', 'm ∝ S_t^½·L^(3/2)·(ρ/G^½)'] },
      { id: 'shaft-str', constraint: 'Resistência', freeVar: 'Área da seção (forma fixa)', num: 'sy^(2/3)', chartY: 'sy', objectives: STRUCT,
        derivation: ['m = A·L·ρ', 'T = σy·J/r, com J/r ∝ A^(3/2)', 'm ∝ T^(2/3)·L·(ρ/σy^(2/3))'] },
    ],
  },
  {
    id: 'spring', label: 'Mola', desc: 'armazenar energia elástica', icon: 'spring', category: 'Mecânico',
    cases: [
      { id: 'spring-energy', constraint: 'Energia armazenada sem escoar', freeVar: 'Tamanho da mola', num: 'sy^2/E', chartY: 'sy', objectives: ['volume', 'mass', 'cost'],
        derivation: ['W/V = σ²/(2E)', 'σ ≤ σy', 'W/V máx = σy²/(2E)'] },
    ],
  },
  {
    id: 'hinge', label: 'Dobradiça elástica', desc: 'flexíveis sem quebrar', icon: 'hinge', category: 'Mecânico',
    cases: [
      { id: 'hinge-flex', constraint: 'Máxima flexão sem escoar', freeVar: 'Espessura', num: 'sy/E', chartY: 'sy', objectives: ['volume'],
        derivation: ['1/R = 2σ/(E·t)', 'σ ≤ σy', '1/R máx ∝ σy/E'] },
    ],
  },
  {
    id: 'vessel', label: 'Vaso de pressão', desc: 'tanques, cilindros', icon: 'vessel', category: 'Mecânico',
    cases: [
      { id: 'vessel-ybb', constraint: 'Escoar antes de fraturar', freeVar: 'Tamanho de trinca tolerado', num: 'K1c/sy', chartY: 'K1c', objectives: ['volume'],
        derivation: ['σ = C·K₁c/√(π·a)', 'Escoa antes se σy < σ', 'Maximizar K₁c/σy'] },
      { id: 'vessel-lbb', constraint: 'Vazar antes de romper', freeVar: 'Espessura da parede', num: 'K1c^2/sy', chartY: 'K1c', objectives: ['volume'],
        derivation: ['Trinca atravessa a parede (a = t/2) antes de ser instável', 'σ = p·R/(2t)', 'Maximizar K₁c²/σy'] },
      { id: 'vessel-light', constraint: 'Resistência', freeVar: 'Espessura da parede', num: 'sy', chartY: 'sy', objectives: STRUCT,
        derivation: ['m = 4π·R²·t·ρ', 'σ = p·R/(2t) ≤ σy', 'm = 2π·p·R³·(ρ/σy)'] },
    ],
  },
  {
    id: 'insulation', label: 'Isolamento térmico', desc: 'paredes, fornos', icon: 'thermal', category: 'Térmico',
    cases: [
      { id: 'ins-steady', constraint: 'Fluxo de calor mínimo (regime permanente)', freeVar: 'Nenhuma (espessura fixa)', num: '1/lambda', chartY: 'lambda', objectives: ['volume', 'cost'],
        derivation: ['q = λ·ΔT/t', 'Minimizar λ'] },
    ],
  },
  {
    id: 'thermal-shock', label: 'Resistência a choque térmico', desc: 'peças sob variação brusca', icon: 'thermal', category: 'Térmico',
    cases: [
      { id: 'tshock', constraint: 'Suportar ΔT sem trincar', freeVar: 'Nenhuma', num: 'dTs', chartY: 'dTs', objectives: ['volume', 'cost'],
        derivation: ['ΔTs ≈ σts/(E·α)', 'Maximizar ΔTs'] },
    ],
  },
  {
    id: 'thermal-dist', label: 'Estabilidade térmica', desc: 'instrumentos de precisão', icon: 'thermal', category: 'Térmico',
    cases: [
      { id: 'tdist', constraint: 'Mínima distorção com fluxo de calor', freeVar: 'Nenhuma', num: 'lambda/alpha', chartY: 'lambda', objectives: ['volume'],
        derivation: ['Distorção ∝ α/λ', 'Maximizar λ/α'] },
    ],
  },
  {
    id: 'busbar', label: 'Condutor / barramento', desc: 'condução elétrica', icon: 'electric', category: 'Elétrico',
    cases: [
      { id: 'busbar-r', constraint: 'Resistência elétrica fixa', freeVar: 'Área da seção', num: '1/rhoE', chartY: 'rhoE', objectives: ['mass', 'cost', 'volume'],
        derivation: ['R = ρe·L/A', 'A = ρe·L/R', 'm = ρe·ρ·L²/R  →  minimizar ρe·ρ'] },
    ],
  },
]

/** Monta a expressão final do índice para um caso e um objetivo. */
export function buildIndex(c: IndexCase, obj: ObjectiveKey): { expr: string; chartX: string; chartY: string } {
  const o = objectives[obj].expr
  const expr = o ? `(${c.num})/(${o})` : c.num
  return { expr, chartX: o || 'rho', chartY: c.chartY }
}

export function findCase(id: string): { comp: ComponentDef; c: IndexCase } | undefined {
  for (const comp of components) {
    const c = comp.cases.find((x) => x.id === id)
    if (c) return { comp, c }
  }
  return undefined
}
