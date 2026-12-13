import { useState } from 'react'
import { useStore, useSelection } from '../../store'
import { Icon } from '../../components/Icon'
import { PropertySelect } from '../../components/PropertySelect'
import { exprTitle, prettyExpr } from '../../core/expr'
import { groupDef } from '../../core/labels'
import { fmt, uid } from '../../core/format'
import { FamilyPicker } from '../../components/FamilyPicker'
import type { Requirement } from '../../core/types'

const kindLabel: Record<Requirement['kind'], string> = {
  index: 'Função e objetivo',
  limit: 'Limite de propriedade',
  group: 'Famílias de materiais',
  box: 'Caixa no gráfico',
  line: 'Linha no gráfico',
}

function NumInput({ value, onChange, label }: { value?: number; onChange: (v?: number) => void; label: string }) {
  const [text, setText] = useState(value === undefined ? '' : String(value))
  return (
    <input className="num" aria-label={label} placeholder={label} value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const t = text.replace(',', '.').trim()
        onChange(t === '' || Number.isNaN(Number(t)) ? undefined : Number(t))
      }} />
  )
}

function RequirementBody({ r }: { r: Requirement }) {
  const db = useStore((s) => s.db)!
  const { updateRequirement, setWizard } = useStore.getState()
  const up = (patch: Partial<Requirement>) => updateRequirement(r.id, patch)

  switch (r.kind) {
    case 'index':
      return (
        <>
          {r.caseLabel && <div className="req-title">{r.caseLabel}</div>}
          <div className="pill accent">Índice M = {prettyExpr(r.expr, db)}</div>
          <div className="row">
            <select value={r.maximize ? 'max' : 'min'} onChange={(e) => up({ maximize: e.target.value === 'max' })} aria-label="Objetivo do índice">
              <option value="max">Maximizar</option>
              <option value="min">Minimizar</option>
            </select>
            <span className="muted">corte</span>
            <NumInput key={String(r.threshold)} label={r.maximize ? 'M ≥' : 'M ≤'} value={r.threshold} onChange={(v) => up({ threshold: v })} />
          </div>
          <button className="link" onClick={() => setWizard(true)}>Editar no assistente</button>
        </>
      )
    case 'limit': {
      const unit = db.prop(r.expr)?.unit
      return (
        <>
          <PropertySelect value={r.expr} onChange={(expr) => up({ expr })} />
          <div className="row">
            <NumInput label="mín." value={r.min} onChange={(v) => up({ min: v })} />
            <span className="muted">a</span>
            <NumInput label="máx." value={r.max} onChange={(v) => up({ max: v })} />
            {unit && <span className="muted">{unit}</span>}
          </div>
        </>
      )
    }
    case 'group':
      if (!r.classes && r.groups?.length) {
        // Projeto antigo (grupos de cor): mostra os grupos e oferece converter.
        return (
          <div className="small">
            {r.groups.map((g) => groupDef(g).label).join(', ')}
            <button className="link" onClick={() => up({ classes: [], groups: undefined })}>Trocar por famílias e subclasses</button>
          </div>
        )
      }
      return <FamilyPicker value={r.classes ?? []} onChange={(classes) => up({ classes })} />
    case 'line':
      return (
        <>
          <div className="small">{exprTitle(r.y.expr, db)} × {exprTitle(r.x.expr, db)}</div>
          <div className="row">
            <span className="muted">inclinação</span>
            <NumInput key={String(r.slope)} label="inclinação" value={r.slope} onChange={(v) => v !== undefined && up({ slope: v })} />
            <select value={r.above ? 'a' : 'b'} onChange={(e) => up({ above: e.target.value === 'a' })} aria-label="Lado aprovado">
              <option value="a">acima</option>
              <option value="b">abaixo</option>
            </select>
          </div>
          <div className="muted small">Passa por ({fmt(r.x0)}; {fmt(r.y0)}). Clique de novo no gráfico para mover.</div>
        </>
      )
    case 'box':
      return (
        <div className="small">
          <div>{exprTitle(r.x.expr, db)}: {fmt(r.x.min)} – {fmt(r.x.max)}</div>
          <div>{exprTitle(r.y.expr, db)}: {fmt(r.y.min)} – {fmt(r.y.max)}</div>
        </div>
      )
  }
}

export function RequirementsPanel() {
  const db = useStore((s) => s.db)!
  const reqs = useStore((s) => s.project.requirements)
  const sel = useSelection()!
  const { addRequirement, updateRequirement, removeRequirement, moveRequirement, setWizard, setTool } = useStore.getState()
  const [menu, setMenu] = useState(false)
  const total = db.materials.length
  const hasIndex = reqs.some((r) => r.kind === 'index')

  return (
    <aside className="req-panel">
      <div className="panel-head">
        <h2>Requisitos</h2>
        <button className="btn small" onClick={() => setWizard(true)}><Icon name="wand" size={15} />Assistente</button>
      </div>

      {reqs.length === 0 && (
        <div className="empty">
          <b>Comece pelos requisitos</b>
          <p>Use o assistente para descrever o componente e o objetivo, ou adicione limites diretamente.</p>
          <button className="btn primary" onClick={() => setWizard(true)}><Icon name="wand" size={15} />Abrir assistente</button>
        </div>
      )}

      {reqs.map((r, i) => {
        const f = sel.funnel.get(r.id)
        return (
          <div key={r.id} className={`req-card ${r.enabled ? '' : 'disabled'}`}>
            <div className="req-head">
              <label className="req-kind">
                <input type="checkbox" checked={r.enabled} onChange={(e) => updateRequirement(r.id, { enabled: e.target.checked })} />
                {i + 1} · {kindLabel[r.kind]}
              </label>
              <div className="req-actions">
                <button className="icon-btn" aria-label="Subir" onClick={() => moveRequirement(r.id, -1)}><Icon name="up" size={14} /></button>
                <button className="icon-btn" aria-label="Descer" onClick={() => moveRequirement(r.id, 1)}><Icon name="down" size={14} /></button>
                <button className="icon-btn" aria-label="Remover" onClick={() => removeRequirement(r.id)}><Icon name="trash" size={14} /></button>
              </div>
            </div>
            <RequirementBody r={r} />
            {r.enabled && f && (
              <>
                <div className="bar"><div style={{ width: `${Math.max(1, (f.after / total) * 100)}%` }} /></div>
                <div className="muted small">{r.kind === 'index' && r.threshold === undefined ? `ranqueia ${f.after} com dados` : `${f.before} → ${f.after} passam`}</div>
              </>
            )}
          </div>
        )
      })}

      <div className="add-wrap">
        <button className="btn dashed" onClick={() => setMenu(!menu)}><Icon name="plus" size={15} />Adicionar requisito</button>
        {menu && (
          <div className="menu" onMouseLeave={() => setMenu(false)}>
            <button onClick={() => { setMenu(false); setWizard(true) }}>{hasIndex ? 'Trocar função e objetivo (assistente)' : 'Função e objetivo (assistente)'}</button>
            <button onClick={() => { setMenu(false); addRequirement({ id: uid(), kind: 'limit', enabled: true, expr: 'E', min: undefined, max: undefined }) }}>Limite de propriedade</button>
            <button onClick={() => { setMenu(false); addRequirement({ id: uid(), kind: 'group', enabled: true, classes: [] }) }}>Famílias de materiais</button>
            <button onClick={() => { setMenu(false); setTool('box') }}>Caixa no gráfico (arrastar)</button>
            <button onClick={() => { setMenu(false); setTool('index') }}>Linha no gráfico (clicar)</button>
          </div>
        )}
      </div>

      <div className="candidates">
        <span>Candidatos finais</span>
        <b>{sel.passCount} <small>de {total}</small></b>
      </div>
    </aside>
  )
}
