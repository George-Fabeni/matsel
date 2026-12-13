import { parse, type MathNode, type EvalFunction } from 'mathjs'
import type { MaterialDB } from './data/source'
import type { MaterialRecord } from './types'

export interface Compiled {
  expr: string
  vars: string[]
  fn: EvalFunction
  error?: string
}

export interface Evaluated {
  lo: number
  hi: number
  /** Valor representativo (média geométrica da faixa quando positiva). */
  mid: number
}

const cache = new Map<string, Compiled>()

/** Compila uma expressão (ex.: "E^(1/2)/rho") e lista as propriedades que ela usa. */
export function compile(expr: string, db: MaterialDB): Compiled {
  const hit = cache.get(expr)
  if (hit) return hit
  let out: Compiled
  try {
    const node: MathNode = parse(expr)
    const vars = new Set<string>()
    node.traverse((n, _path, parent) => {
      if (n.type === 'SymbolNode') {
        const name = (n as unknown as { name: string }).name
        const isFnName = parent && parent.type === 'FunctionNode' && (parent as unknown as { fn: MathNode }).fn === n
        if (!isFnName && db.hasProp(name)) vars.add(name)
      }
    })
    const unknown: string[] = []
    node.traverse((n, _p, parent) => {
      if (n.type !== 'SymbolNode') return
      const name = (n as unknown as { name: string }).name
      const isFnName = parent && parent.type === 'FunctionNode' && (parent as unknown as { fn: MathNode }).fn === n
      if (!isFnName && !db.hasProp(name) && !['pi', 'e'].includes(name)) unknown.push(name)
    })
    out = { expr, vars: [...vars], fn: node.compile() }
    if (unknown.length) out.error = `Símbolo desconhecido: ${unknown.join(', ')}`
    else if (!vars.size) out.error = 'A expressão não usa nenhuma propriedade'
  } catch (e) {
    out = { expr, vars: [], fn: { evaluate: () => NaN } as unknown as EvalFunction, error: (e as Error).message }
  }
  cache.set(expr, out)
  return out
}

/**
 * Avalia a expressão sobre as faixas min–max do material.
 * Testa todas as combinações de extremos (exato para funções monotônicas,
 * que é o caso dos índices de desempenho) e um ponto central.
 */
export function evaluate(c: Compiled, m: MaterialRecord, db: MaterialDB): Evaluated | null {
  if (c.error) return null
  const ranges: [number, number][] = []
  for (const k of c.vars) {
    const r = db.value(m, k)
    if (!r) return null
    ranges.push(r)
  }
  const n = ranges.length
  const scope: Record<string, number> = {}
  let lo = Infinity
  let hi = -Infinity
  const corners = n <= 6 ? 1 << n : 0
  for (let mask = 0; mask < corners; mask++) {
    for (let i = 0; i < n; i++) scope[c.vars[i]] = ranges[i][(mask >> i) & 1]
    const v = Number(c.fn.evaluate(scope))
    if (Number.isFinite(v)) {
      if (v < lo) lo = v
      if (v > hi) hi = v
    }
  }
  for (let i = 0; i < n; i++) {
    const [a, b] = ranges[i]
    scope[c.vars[i]] = a > 0 && b > 0 ? Math.sqrt(a * b) : (a + b) / 2
  }
  const mid = Number(c.fn.evaluate(scope))
  if (!Number.isFinite(mid)) return null
  if (!Number.isFinite(lo)) lo = hi = mid
  return { lo: Math.min(lo, mid), hi: Math.max(hi, mid), mid }
}

/** Avalia a expressão com valores pontuais (usado para colocar a linha de índice no gráfico). */
export function evaluateAt(c: Compiled, scope: Record<string, number>): number {
  if (c.error) return NaN
  return Number(c.fn.evaluate(scope))
}

/** Título legível para uma expressão: usa o nome da propriedade quando a expressão é só ela. */
export function exprTitle(expr: string, db: MaterialDB): string {
  const p = db.prop(expr.trim())
  if (p) return p.unit ? `${p.label} (${p.unit})` : p.label
  return prettyExpr(expr, db)
}

export function prettyExpr(expr: string, db: MaterialDB): string {
  let s = expr
  const keys = [...db.props].sort((a, b) => b.key.length - a.key.length)
  for (const p of keys) s = s.replace(new RegExp(`\\b${p.key}\\b`, 'g'), p.symbol)
  return s.replace(/\*/g, '·').replace(/\^\(1\/2\)/g, '½').replace(/\^\(1\/3\)/g, '⅓').replace(/\^\(2\/3\)/g, '^⅔')
}
