// Modelo de dados do MatSel. Qualquer fonte de dados (planilha do EduPack, base aberta,
// banco próprio) precisa produzir um Dataset neste formato.

export type Range = [number, number]

export interface PropertyDef {
  /** Identificador usado em expressões (ex.: "E", "rho", "sy"). */
  key: string
  label: string
  /** Símbolo para exibição (ex.: "ρ", "σy"). */
  symbol: string
  unit: string
  group: string
  sourceName?: string
}

export interface MaterialRecord {
  id: string
  name: string
  family: string
  class: string
  /** Valores alinhados com Dataset.properties; null = sem dado. */
  v: (Range | null)[]
  /** Informações gerais em texto: pares [campo, valor] (designação, usos típicos...). */
  info?: [string, string][]
  /** Composição: pares [componente, valor], ex.: ["Al", "90 – 92 %"] ou ["Polímero base", "PP"]. */
  comp?: [string, string][]
}

export interface Dataset {
  meta: { name: string; source: string; createdAt?: string }
  properties: PropertyDef[]
  materials: MaterialRecord[]
}

/** Eixo de gráfico: uma propriedade ou uma expressão (ex.: "E^(1/3)/rho"). */
export interface Axis {
  expr: string
  title?: string
  log: boolean
}

export interface ChartDef {
  id: string
  x: Axis
  y: Axis
  /** Rótulos fixados pelo usuário: deslocamento (px) do canto do rótulo em relação ao centro da elipse. */
  labels?: { id: string; dx: number; dy: number }[]
}

interface ReqBase {
  id: string
  enabled: boolean
  title?: string
}

/** Índice de desempenho: ranqueia e, opcionalmente, corta abaixo de um limite. */
export interface IndexRequirement extends ReqBase {
  kind: 'index'
  expr: string
  maximize: boolean
  /** Corte opcional: passa quem tem índice melhor que este valor. */
  threshold?: number
  /** Descrição do caso que gerou o índice (vem do assistente). */
  caseLabel?: string
  caseId?: string
  objective?: string
  /** Eixos sugeridos para ver o índice como reta no gráfico. */
  chartX?: string
  chartY?: string
}

export interface LimitRequirement extends ReqBase {
  kind: 'limit'
  expr: string
  min?: number
  max?: number
}

export interface GroupRequirement extends ReqBase {
  kind: 'group'
  /** Subclasses aceitas, como "família|classe". Vazio = todas. */
  classes?: string[]
  /** Formato antigo (grupos de cor); mantido só para abrir projetos antigos. */
  groups?: string[]
}

/** Linha de seleção desenhada no gráfico (estilo EduPack): passa quem fica do lado escolhido. */
export interface LineRequirement extends ReqBase {
  kind: 'line'
  chartId: string
  x: { expr: string; log: boolean }
  y: { expr: string; log: boolean }
  slope: number
  x0: number
  y0: number
  above: boolean
}

export interface BoxRequirement extends ReqBase {
  kind: 'box'
  chartId: string
  x: { expr: string; min: number; max: number }
  y: { expr: string; min: number; max: number }
}

export type Requirement = IndexRequirement | LimitRequirement | GroupRequirement | BoxRequirement | LineRequirement

export const classKey = (family: string, cls: string) => `${family}|${cls}`

export interface Project {
  version: 1
  name: string
  requirements: Requirement[]
  charts: ChartDef[]
  activeChartId: string
  compareIds: string[]
}
