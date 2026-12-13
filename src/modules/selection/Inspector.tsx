import { useStore, useSelection } from '../../store'
import { classLabel, familyLabel, groupDef, groupOf } from '../../core/labels'
import { fmt, fmtRange } from '../../core/format'
import { compile, exprTitle } from '../../core/expr'
import type { Requirement } from '../../core/types'

const KEY_PROPS = ['rho', 'E', 'sy', 'K1c', 'Tmax', 'lambda', 'Cm', 'CO2']

function reqName(r: Requirement, db: NonNullable<ReturnType<typeof useStore.getState>['db']>) {
  switch (r.kind) {
    case 'index': return r.caseLabel ?? 'Índice'
    case 'limit': return exprTitle(r.expr, db)
    case 'group': return 'Famílias'
    case 'box': return 'Caixa no gráfico'
    case 'line': return 'Linha no gráfico'
  }
}

export function Inspector() {
  const db = useStore((s) => s.db)!
  const id = useStore((s) => s.selectedId)
  const reqs = useStore((s) => s.project.requirements)
  const compareIds = useStore((s) => s.project.compareIds)
  const sel = useSelection()!
  const { openDatasheet, toggleCompare, setModule } = useStore.getState()
  const m = id ? db.get(id) : undefined

  if (!m) {
    return (
      <aside className="inspector">
        <div className="muted small">Inspetor</div>
        <p className="muted">Clique numa bolha do gráfico ou numa linha dos resultados para ver o material aqui. Duplo clique abre a ficha completa.</p>
      </aside>
    )
  }
  const i = db.materials.indexOf(m)
  const g = groupDef(groupOf(m))
  const extra = new Set<string>()
  reqs.forEach((r) => r.kind === 'limit' && compile(r.expr, db).vars.forEach((v) => extra.add(v)))
  const keys = [...new Set([...KEY_PROPS, ...extra])].filter((k) => db.hasProp(k))
  const rank = sel.ranked.indexOf(i)

  return (
    <aside className="inspector">
      <div className="muted small">Inspetor</div>
      <h2>{m.name}</h2>
      <div className="muted small"><i className="dot" style={{ background: g.color }} />{familyLabel(m.family)} › {classLabel(m.class)}</div>
      <dl className="kv">
        {keys.map((k) => {
          const p = db.prop(k)!
          return (
            <div key={k}><dt>{p.label}</dt><dd>{fmtRange(db.value(m, k))} <small>{p.unit}</small></dd></div>
          )
        })}
        {sel.rankReq && <div><dt>Índice M</dt><dd className="strong">{fmt(sel.rankValues?.[i]?.mid)}</dd></div>}
      </dl>
      {reqs.length > 0 && (
        <div className="checks">
          {reqs.filter((r) => r.enabled).map((r) => {
            const ok = sel.perReq.get(r.id)?.[i] === 1
            return <div key={r.id} className={ok ? 'ok' : 'fail'}>{ok ? '✓' : '✕'} {reqName(r, db)}</div>
          })}
          <div className="note">{sel.pass[i] ? (rank >= 0 && sel.rankReq ? `Passa em tudo · ${rank + 1}º no índice` : 'Passa em todos os requisitos') : 'Reprovado em algum requisito'}</div>
        </div>
      )}
      <button className="btn primary" onClick={() => openDatasheet(m.id)}>Abrir ficha completa</button>
      <button className="btn" onClick={() => toggleCompare(m.id)}>{compareIds.includes(m.id) ? 'Remover da comparação' : 'Adicionar à comparação'}</button>
      <button className="btn" onClick={() => setModule('calc')}>Dimensionar viga com este material</button>
    </aside>
  )
}
