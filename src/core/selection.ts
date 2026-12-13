import type { MaterialDB } from './data/source'
import { compile, evaluate, type Evaluated } from './expr'
import { groupOf } from './labels'
import { classKey, type Requirement } from './types'

export interface SelectionResult {
  /** pass[i] = material i passa em todos os requisitos ativos. */
  pass: Uint8Array
  passCount: number
  /** Resultado por requisito: 1 passa, 0 falha. */
  perReq: Map<string, Uint8Array>
  /** Contagem do funil: quantos restam depois de cada requisito ativo, na ordem. */
  funnel: Map<string, { before: number; after: number }>
  /** Índice usado no ranking (primeiro requisito de índice ativo). */
  rankReq?: Requirement & { kind: 'index' }
  rankValues?: (Evaluated | null)[]
  /** Materiais aprovados, já ordenados. */
  ranked: number[]
}

export function evalRequirement(req: Requirement, db: MaterialDB): { pass: Uint8Array; values?: (Evaluated | null)[] } {
  const n = db.materials.length
  const pass = new Uint8Array(n)
  switch (req.kind) {
    case 'index': {
      const c = compile(req.expr, db)
      const values = db.materials.map((m) => evaluate(c, m, db))
      for (let i = 0; i < n; i++) {
        const v = values[i]
        if (!v) continue
        if (req.threshold === undefined) pass[i] = 1
        else pass[i] = (req.maximize ? v.mid >= req.threshold : v.mid <= req.threshold) ? 1 : 0
      }
      return { pass, values }
    }
    case 'limit': {
      const c = compile(req.expr, db)
      for (let i = 0; i < n; i++) {
        const v = evaluate(c, db.materials[i], db)
        if (!v) continue
        // Critério do EduPack: a faixa do material precisa caber no limite pedido.
        const okMin = req.min === undefined || v.lo >= req.min
        const okMax = req.max === undefined || v.hi <= req.max
        pass[i] = okMin && okMax ? 1 : 0
      }
      return { pass }
    }
    case 'group': {
      if (req.classes) {
        const set = new Set(req.classes)
        for (let i = 0; i < n; i++) {
          const m = db.materials[i]
          pass[i] = set.size === 0 || set.has(classKey(m.family, m.class)) ? 1 : 0
        }
      } else {
        const set = new Set(req.groups ?? [])
        for (let i = 0; i < n; i++) pass[i] = set.size === 0 || set.has(groupOf(db.materials[i])) ? 1 : 0
      }
      return { pass }
    }
    case 'line': {
      const cx = compile(req.x.expr, db)
      const cy = compile(req.y.expr, db)
      const f = (v: number, log: boolean) => (log ? Math.log10(v) : v)
      const ref = f(req.y0, req.y.log) - req.slope * f(req.x0, req.x.log)
      for (let i = 0; i < n; i++) {
        const m = db.materials[i]
        const x = evaluate(cx, m, db)
        const y = evaluate(cy, m, db)
        if (!x || !y || (req.x.log && x.mid <= 0) || (req.y.log && y.mid <= 0)) continue
        const c = f(y.mid, req.y.log) - req.slope * f(x.mid, req.x.log)
        pass[i] = (req.above ? c >= ref : c <= ref) ? 1 : 0
      }
      return { pass }
    }
    case 'box': {
      const cx = compile(req.x.expr, db)
      const cy = compile(req.y.expr, db)
      for (let i = 0; i < n; i++) {
        const m = db.materials[i]
        const x = evaluate(cx, m, db)
        const y = evaluate(cy, m, db)
        if (!x || !y) continue
        pass[i] = x.mid >= req.x.min && x.mid <= req.x.max && y.mid >= req.y.min && y.mid <= req.y.max ? 1 : 0
      }
      return { pass }
    }
  }
}

export function runSelection(reqs: Requirement[], db: MaterialDB): SelectionResult {
  const n = db.materials.length
  const pass = new Uint8Array(n).fill(1)
  const perReq = new Map<string, Uint8Array>()
  const funnel = new Map<string, { before: number; after: number }>()
  let count = n
  let rankReq: SelectionResult['rankReq']
  let rankValues: SelectionResult['rankValues']

  for (const req of reqs) {
    const r = evalRequirement(req, db)
    perReq.set(req.id, r.pass)
    if (!req.enabled) continue
    if (req.kind === 'index' && !rankReq) {
      rankReq = req
      rankValues = r.values
    }
    const before = count
    count = 0
    for (let i = 0; i < n; i++) {
      pass[i] = pass[i] & r.pass[i]
      count += pass[i]
    }
    funnel.set(req.id, { before, after: count })
  }

  const ranked: number[] = []
  for (let i = 0; i < n; i++) if (pass[i]) ranked.push(i)
  if (rankReq && rankValues) {
    const sign = rankReq.maximize ? -1 : 1
    const vals = rankValues
    ranked.sort((a, b) => sign * ((vals[a]?.mid ?? 0) - (vals[b]?.mid ?? 0)))
  } else {
    ranked.sort((a, b) => db.materials[a].name.localeCompare(db.materials[b].name))
  }
  return { pass, passCount: count, perReq, funnel, rankReq, rankValues, ranked }
}
