// Cliente do servidor local de fases (calphad-server, pycalphad). O Vite encaminha /api/fases para a porta 8765.

export type Sistema = 'aco' | 'al'
export type Composicao = Record<string, number>

export interface FaseT { fase: string; nome: string; grupo: string; massa: number; molar: number; comp: Record<string, number> }
export interface Ponto { T: number; fases: FaseT[] }
export interface Estab { fase: string; nome: string; grupo: string; de: number | null; ate: number | null; max_molar: number; T_max: number }
export interface Item { nome: string; pct: number }

export interface Scheil {
  curva: { T: number; fs: number }[]
  completo: boolean
  liquido_restante: number
  T_final: number
  fases: FaseT[]
}

export interface Micro {
  tipo: string
  resumo: string
  notas: string[]
  lento?: { T_ref: number; itens: Item[]; ferrita_total?: number; carboneto_total?: number }
  tempera?: { T_aust: number; ms: number; modelo_ms: string; ms_fora_faixa: boolean; C_austenita: number; itens: Item[] }
  solubilizacao?: { de: number; ate: number } | null
  T_envelhecimento?: number
  endurecedoras?: { fase: string; nome: string; pct_envelhecido: number; pct_solubilizado: number; solvus: number | null; sequencia: string }[]
  insoluveis?: Item[]
}

interface Cabecalho {
  sistema: Sistema
  base_dados: string
  composicao: Composicao
  ignorados: { elemento: string; pct: number; motivo: string }[]
  avisos: string[]
}

export interface StepResult extends Cabecalho {
  pontos: Ponto[]
  criticas: Partial<Record<'liquidus' | 'solidus' | 'ae1' | 'ae3' | 'acm', number | null>>
  estabilidade: Estab[]
  scheil: Scheil | null
  microestrutura: Micro
}
export interface EqResult extends Cabecalho, Ponto {}

export class ServidorDesligado extends Error {}

async function post<T>(rota: string, corpo: unknown, signal?: AbortSignal): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api/fases/${rota}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), signal,
    })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new ServidorDesligado()
  }
  const json = r.headers.get('content-type')?.includes('application/json')
  if (!json) throw new ServidorDesligado() // o proxy respondeu sem o servidor, ou o app está em um site estático
  const d = await r.json()
  if (!r.ok) throw new Error(typeof d.detail === 'string' ? d.detail : 'Dados inválidos para o cálculo.')
  return d as T
}

export interface Pedido { sistema: Sistema; composicao: Composicao; grafita: boolean }
export const calcularStep = (p: Pedido, scheil: boolean, signal?: AbortSignal) => post<StepResult>('step', { ...p, scheil }, signal)
export const calcularEquilibrio = (p: Pedido, T: number, signal?: AbortSignal) => post<EqResult>('equilibrium', { ...p, T }, signal)
