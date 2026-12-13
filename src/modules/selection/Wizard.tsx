import { useMemo, useState } from 'react'
import { useStore } from '../../store'
import { components, objectives, buildIndex, findCase, type ObjectiveKey } from '../../core/indices'
import { prettyExpr } from '../../core/expr'
import { runSelection } from '../../core/selection'
import { groups } from '../../core/labels'
import { fmt, uid } from '../../core/format'
import type { GroupRequirement, IndexRequirement, LimitRequirement, Requirement } from '../../core/types'

const STEPS = ['Componente', 'Restrições', 'Objetivo e índice', 'Gráfico', 'Concluir']

const QUICK_LIMITS: { key: string; dir: 'min' | 'max'; label: string }[] = [
  { key: 'E', dir: 'min', label: 'Módulo de Young mínimo' },
  { key: 'sy', dir: 'min', label: 'Limite de escoamento mínimo' },
  { key: 'K1c', dir: 'min', label: 'Tenacidade à fratura mínima' },
  { key: 'Tmax', dir: 'min', label: 'Temperatura máxima de serviço mínima' },
  { key: 'Tmin', dir: 'max', label: 'Temperatura mínima de serviço máxima' },
  { key: 'rho', dir: 'max', label: 'Densidade máxima' },
  { key: 'Cm', dir: 'max', label: 'Preço máximo' },
  { key: 'CO2', dir: 'max', label: 'Pegada de CO₂ máxima' },
  { key: 'lambda', dir: 'max', label: 'Condutividade térmica máxima' },
  { key: 'rhoE', dir: 'min', label: 'Resistividade elétrica mínima (isolante)' },
]

function ComponentIcon({ id, on }: { id: string; on: boolean }) {
  const stroke = on ? '#0f6b5c' : '#6a645a'
  const d: Record<string, string> = {
    tie: 'M4 16h48M10 10l-6 6 6 6M46 10l6 6-6 6',
    beam: 'M4 18q24 8 48 0M4 22v6M52 22v6M28 4v12M24 12l4 4 4-4',
    panel: 'M4 12h48v6H4zM28 2v10',
    column: 'M28 4v24M22 4h12M22 28h12M24 10l4-4 4 4',
    shaft: 'M12 8h36M12 24h36M12 8a4 8 0 1 0 0 16M44 6a8 10 0 0 1 0 20',
    spring: 'M8 16l5-8 6 16 6-16 6 16 6-16 6 16 5-8',
    hinge: 'M6 26h18q4 0 8-10t8-10h10',
    vessel: 'M16 6h24a8 8 0 0 1 8 8v4a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8v-4a8 8 0 0 1 8-8z',
    thermal: 'M28 4v16M22 26a6 6 0 1 0 12 0 6 6 0 1 0-12 0M40 8q4 4 0 8t0 8M14 8q4 4 0 8t0 8',
    electric: 'M30 2L16 18h12l-4 12 16-18H28z',
  }
  return <svg width="56" height="32" viewBox="0 0 56 32" fill="none" stroke={stroke} strokeWidth="2" aria-hidden="true"><path d={d[id] ?? d.beam} /></svg>
}

export function Wizard() {
  const db = useStore((s) => s.db)!
  const existing = useStore((s) => s.project.requirements)
  const { replaceRequirements, setWizard, addChart, select } = useStore.getState()
  const oldIndex = existing.find((r): r is IndexRequirement => r.kind === 'index')
  const oldCase = oldIndex?.caseId ? findCase(oldIndex.caseId) : undefined

  const [step, setStep] = useState(0)
  const [compId, setCompId] = useState(oldCase?.comp.id ?? 'beam')
  const comp = components.find((c) => c.id === compId)!
  const [caseId, setCaseId] = useState(oldCase?.c.id ?? comp.cases[0].id)
  const ic = comp.cases.find((c) => c.id === caseId) ?? comp.cases[0]
  const [obj, setObj] = useState<ObjectiveKey>((oldIndex?.objective as ObjectiveKey) ?? 'mass')
  const objective = ic.objectives.includes(obj) ? obj : ic.objectives[0]

  const [limits, setLimits] = useState<Record<string, { min?: string; max?: string }>>(() => {
    const out: Record<string, { min?: string; max?: string }> = {}
    existing.forEach((r) => {
      if (r.kind === 'limit' && db.hasProp(r.expr)) out[r.expr] = { min: r.min?.toString(), max: r.max?.toString() }
    })
    return out
  })
  // Por padrão, fibras soltas e fluidos ficam de fora: não servem como material de peça.
  const [fams, setFams] = useState<string[]>(() => existing.find((r): r is GroupRequirement => r.kind === 'group')?.groups
    ?? groups.map((g) => g.id).filter((g) => g !== 'fibers' && g !== 'fluids'))
  const [makeChart, setMakeChart] = useState(true)
  const [cut, setCut] = useState<'none' | '10' | '20' | '50'>('none')

  const idx = buildIndex(ic, objective)
  const caseLabel = `${comp.label}, ${ic.constraint.toLowerCase()} · ${objective === 'volume' ? 'minimizar volume' : `minimizar ${objectives[objective].label.toLowerCase()}`}`

  const limitReqs: LimitRequirement[] = Object.entries(limits).flatMap(([key, v]) => {
    const num = (s?: string) => (s && s.trim() !== '' && !Number.isNaN(Number(s.replace(',', '.'))) ? Number(s.replace(',', '.')) : undefined)
    const min = num(v.min)
    const max = num(v.max)
    if (min === undefined && max === undefined) return []
    const old = existing.find((r): r is LimitRequirement => r.kind === 'limit' && r.expr === key)
    return [{ id: old?.id ?? uid(), kind: 'limit', enabled: true, expr: key, min, max }]
  })
  const groupReq: GroupRequirement[] = fams.length ? [{ id: existing.find((r) => r.kind === 'group')?.id ?? uid(), kind: 'group', enabled: true, groups: fams }] : []
  const indexReq: IndexRequirement = {
    id: oldIndex?.id ?? uid(), kind: 'index', enabled: true, expr: idx.expr, maximize: true,
    caseLabel, caseId: ic.id, objective, chartX: idx.chartX, chartY: idx.chartY,
  }

  const preview = useMemo(() => runSelection([...limitReqs, ...groupReq, indexReq], db),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(limitReqs), JSON.stringify(groupReq), idx.expr, db])
  const top = preview.ranked.slice(0, 6)
  const best = top.length ? preview.rankValues?.[top[0]]?.mid ?? 1 : 1

  const apply = () => {
    let threshold: number | undefined
    if (cut !== 'none') {
      const n = Number(cut)
      const i = preview.ranked[Math.min(n, preview.ranked.length) - 1]
      const v = i !== undefined ? preview.rankValues?.[i]?.mid : undefined
      if (v !== undefined) threshold = v
    }
    const keep = existing.filter((r) => r.kind === 'box')
    const next: Requirement[] = [{ ...indexReq, threshold }, ...limitReqs, ...groupReq, ...keep]
    replaceRequirements(next)
    if (makeChart) addChart({ x: { expr: idx.chartX, log: true }, y: { expr: idx.chartY, log: true } })
    if (preview.ranked[0] !== undefined) select(db.materials[preview.ranked[0]].id)
    setWizard(false)
  }

  return (
    <div className="wizard-bg">
      <div className="wizard" role="dialog" aria-label="Assistente de seleção">
        <header className="wz-head">
          <b>Assistente de seleção</b>
          <ol className="wz-steps">
            {STEPS.map((s, i) => (
              <li key={s} className={i < step ? 'done' : i === step ? 'cur' : ''}>
                <button onClick={() => setStep(i)}><span>{i < step ? '✓' : i + 1}</span>{s}</button>
              </li>
            ))}
          </ol>
          <button className="icon-btn" aria-label="Fechar assistente" onClick={() => setWizard(false)}>✕</button>
        </header>

        <div className="wz-body">
          <section className="wz-main">
            {step === 0 && (
              <>
                <h1>Que componente você está projetando?</h1>
                <p className="lead">Escolha a forma de carregamento. O assistente deduz o índice de desempenho a partir dela.</p>
                {(['Mecânico', 'Térmico', 'Elétrico'] as const).map((cat) => (
                  <div key={cat}>
                    <h3>{cat}</h3>
                    <div className="wz-gallery">
                      {components.filter((c) => c.category === cat).map((c) => (
                        <button key={c.id} className={`wz-card ${c.id === compId ? 'on' : ''}`} onClick={() => { setCompId(c.id); setCaseId(c.cases[0].id) }}>
                          <ComponentIcon id={c.icon} on={c.id === compId} />
                          <b>{c.label}</b><span>{c.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </>
            )}

            {step === 1 && (
              <>
                <h1>Quais limites o material precisa respeitar?</h1>
                <p className="lead">Preencha só o que importa. Materiais cuja faixa sai do limite são descartados.</p>
                <div className="wz-limits">
                  {QUICK_LIMITS.filter((q) => db.hasProp(q.key)).map((q) => {
                    const p = db.prop(q.key)!
                    const v = limits[q.key] ?? {}
                    return (
                      <label key={q.key} className="wz-limit">
                        <span>{q.label}</span>
                        <div className="row">
                          <span className="muted">{q.dir === 'min' ? '≥' : '≤'}</span>
                          <input className="num" inputMode="decimal" value={(q.dir === 'min' ? v.min : v.max) ?? ''}
                            onChange={(e) => setLimits({ ...limits, [q.key]: { ...v, [q.dir]: e.target.value } })} />
                          <span className="muted">{p.unit}</span>
                        </div>
                      </label>
                    )
                  })}
                </div>
                <h3>Famílias permitidas <span className="muted">(nenhuma marcada = todas)</span></h3>
                <div className="chips">
                  {groups.map((g) => {
                    const on = fams.includes(g.id)
                    return (
                      <button key={g.id} className={`chip ${on ? 'on' : ''}`} style={on ? { background: g.color + '22', borderColor: g.color } : undefined}
                        onClick={() => setFams(on ? fams.filter((x) => x !== g.id) : [...fams, g.id])}>
                        <i style={{ background: g.color }} />{g.label}
                      </button>
                    )
                  })}
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <h1>O que o componente precisa fazer melhor?</h1>
                <p className="lead">{comp.label}: escolha a restrição que governa o projeto, a variável livre e o que minimizar.</p>
                <div className="wz-form">
                  <label>Restrição e variável livre
                    <select value={ic.id} onChange={(e) => setCaseId(e.target.value)}>
                      {comp.cases.map((c) => <option key={c.id} value={c.id}>{c.constraint} · livre: {c.freeVar}</option>)}
                    </select>
                  </label>
                  <label>Minimizar
                    <select value={objective} onChange={(e) => setObj(e.target.value as ObjectiveKey)}>
                      {ic.objectives.map((o) => <option key={o} value={o}>{objectives[o].label} ({objectives[o].hint})</option>)}
                    </select>
                  </label>
                </div>
                <div className="wz-tip">Dica: troque “Massa” por “Custo” e o índice passa a incluir o preço. O ranking ao lado atualiza na hora.</div>
              </>
            )}

            {step === 3 && (
              <>
                <h1>Como você quer ver o resultado?</h1>
                <p className="lead">No gráfico log–log de {db.prop(idx.chartY)?.label ?? idx.chartY} × {db.prop(idx.chartX)?.label ?? prettyExpr(idx.chartX, db)}, o índice vira uma reta. Os melhores materiais ficam acima dela.</p>
                <label className="inline big"><input type="checkbox" checked={makeChart} onChange={(e) => setMakeChart(e.target.checked)} />Criar um gráfico com esses eixos</label>
                <h3>Cortar pelo índice</h3>
                <div className="chips">
                  {(['none', '10', '20', '50'] as const).map((c) => (
                    <button key={c} className={`chip ${cut === c ? 'on' : ''}`} onClick={() => setCut(c)}>{c === 'none' ? 'Só ranquear' : `Manter os ${c} melhores`}</button>
                  ))}
                </div>
                <p className="muted">Depois você pode mover a linha do índice clicando no gráfico com a ferramenta de linha.</p>
              </>
            )}

            {step === 4 && (
              <>
                <h1>Pronto para aplicar</h1>
                <ul className="wz-summary">
                  <li><b>Função e objetivo:</b> {caseLabel}</li>
                  <li><b>Índice:</b> maximizar M = {prettyExpr(idx.expr, db)}</li>
                  <li><b>Limites:</b> {limitReqs.length ? limitReqs.map((l) => `${db.prop(l.expr)?.label} ${l.min !== undefined ? `≥ ${fmt(l.min)}` : ''}${l.max !== undefined ? ` ≤ ${fmt(l.max)}` : ''}`).join('; ') : 'nenhum'}</li>
                  <li><b>Famílias:</b> {fams.length ? fams.map((f) => groups.find((g) => g.id === f)?.label).join(', ') : 'todas'}</li>
                  <li><b>Candidatos:</b> {preview.passCount} de {db.materials.length}{cut !== 'none' ? `, cortando nos ${cut} melhores` : ''}</li>
                </ul>
                <p className="muted">Os requisitos aparecem no painel da esquerda e continuam editáveis.</p>
              </>
            )}
          </section>

          <aside className="wz-side">
            <div className="wz-index">
              <div className="cap">Índice de desempenho</div>
              <div className="formula">M = {prettyExpr(idx.expr, db)}</div>
              <div className="sub">Maximizar · {comp.label.toLowerCase()}, {ic.constraint.toLowerCase()}</div>
              <div className="deriv">{ic.derivation.map((d) => <div key={d}>{d}</div>)}</div>
            </div>
            <div className="wz-preview">
              <b>Prévia do ranking</b>
              <span className="muted small">{preview.passCount} materiais passam nos limites</span>
              {top.map((i) => {
                const v = preview.rankValues?.[i]?.mid ?? 0
                return (
                  <div key={i} className="pv-row">
                    <span title={db.materials[i].name}>{db.materials[i].name}</span>
                    <div className="pv-bar"><div style={{ width: `${Math.max(3, (v / best) * 100)}%` }} /></div>
                    <span className="num">{fmt(v)}</span>
                  </div>
                )
              })}
              {!top.length && <span className="muted">Nenhum material passa nos limites atuais.</span>}
            </div>
          </aside>
        </div>

        <footer className="wz-foot">
          <button className="btn" disabled={step === 0} onClick={() => setStep(step - 1)}>Voltar</button>
          <span className="spacer" />
          {step < 4 && <span className="muted">Próximo: {STEPS[step + 1]}</span>}
          {step < 4 ? <button className="btn green" onClick={() => setStep(step + 1)}>Continuar</button> : <button className="btn green" onClick={apply}>Aplicar requisitos</button>}
        </footer>
      </div>
    </div>
  )
}
