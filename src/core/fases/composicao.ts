import type { MaterialDB } from '../data/source'
import type { MaterialRecord, Range } from '../types'
import type { Composicao, Sistema } from './api'
import { nominalDe } from './nominais'

export interface Origem {
  composicao: Composicao
  /** Faixa da ficha por elemento, para mostrar ao lado do valor usado. */
  faixas: Record<string, Range>
  tipo: 'ficha' | 'mesma-liga' | 'nominal' | 'vazia'
  texto: string
}

const num = (s: string) => Number(s.trim().replace(',', '.'))

/** Lê as linhas "C (carbon)" / "0,38 – 0,43 %" da composição detalhada. */
export function lerFaixas(comp?: [string, string][]): Record<string, Range> {
  const out: Record<string, Range> = {}
  for (const [k, v] of comp ?? []) {
    const el = /^([A-Z][a-z]?) \(/.exec(k)?.[1]
    if (!el || !v.includes('%')) continue
    const [a, b = a] = v.replace('%', '').split('–').map(num)
    if (Number.isFinite(a) && Number.isFinite(b)) out[el] = [a, b]
  }
  return out
}

/** Sistema termodinâmico que serve ao material, ou null se não há base para ele. */
export function sistemaDe(m: MaterialRecord): Sistema | null {
  if (m.family !== 'Metals and alloys') return null
  if (m.class === 'Ferrous') return 'aco'
  const base = m.comp?.find(([k]) => k === 'Material base')?.[1] ?? ''
  if (base.startsWith('Al ') || (!base && /^Alumin(i)?um\b/.test(m.name))) return 'al'
  return null
}

export const baseDe = (s: Sistema) => (s === 'aco' ? 'Fe' : 'Al')

function doMeio(faixas: Record<string, Range>, base: string): Composicao {
  const w: Composicao = {}
  for (const [el, [a, b]] of Object.entries(faixas)) if (el !== base) w[el] = Number(((a + b) / 2).toPrecision(3))
  return w
}

/** "Aluminum, 2024, T4" → "Aluminum, 2024": só quando a segunda parte é uma designação com número. */
function chaveLiga(nome: string): string | null {
  const p = nome.split(',').map((s) => s.trim())
  const i = p.findIndex((s, k) => k > 0 && /\d/.test(s))
  return i > 0 && i < 3 && !/^YS/.test(p[i]) ? p.slice(0, i + 1).join(',') : null
}

export function composicaoDe(m: MaterialRecord, sistema: Sistema, db: MaterialDB): Origem {
  const base = baseDe(sistema)
  const proprias = lerFaixas(m.comp)
  if (Object.keys(proprias).some((e) => e !== base)) {
    return { composicao: doMeio(proprias, base), faixas: proprias, tipo: 'ficha', texto: 'Composição da ficha do material (meio da faixa).' }
  }
  const chave = chaveLiga(m.name)
  const irma = chave && db.materials.find((x) => x !== m && x.comp && x.family === m.family && chaveLiga(x.name) === chave
    && Object.keys(lerFaixas(x.comp)).some((e) => e !== base))
  if (irma) {
    const f = lerFaixas(irma.comp)
    return { composicao: doMeio(f, base), faixas: f, tipo: 'mesma-liga', texto: `Composição de outra condição da mesma liga: ${irma.name}.` }
  }
  const n = nominalDe(m.name, sistema)
  if (n) return { composicao: { ...n.w }, faixas: {}, tipo: 'nominal', texto: `A ficha ainda não tem composição. Usando a composição nominal aproximada da liga ${n.id}: confira antes de usar.` }
  return { composicao: {}, faixas: {}, tipo: 'vazia', texto: 'A ficha ainda não tem composição. Digite os elementos ou comece por uma liga nominal.' }
}
