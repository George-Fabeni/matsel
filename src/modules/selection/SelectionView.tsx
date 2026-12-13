import { useState } from 'react'
import { useStore, useSelection } from '../../store'
import { Icon } from '../../components/Icon'
import { AshbyChart } from '../../components/AshbyChart'
import { RequirementsPanel } from './RequirementsPanel'
import { AxisDialog } from './AxisDialog'
import { saveChartPng } from '../../components/exportChart'
import { Inspector } from './Inspector'
import { compile, evaluate, prettyExpr } from '../../core/expr'
import { groupDef, groupOf } from '../../core/labels'
import { fmt, fmtRange } from '../../core/format'
import type { ChartDef } from '../../core/types'

function chartName(c: ChartDef, sym: (e: string) => string) {
  return `${sym(c.y.expr)} × ${sym(c.x.expr)}`
}

function ChartArea() {
  const db = useStore((s) => s.db)!
  const charts = useStore((s) => s.project.charts)
  const activeId = useStore((s) => s.project.activeChartId)
  const tool = useStore((s) => s.tool)
  const hideFailed = useStore((s) => s.hideFailed)
  const showEnvelopes = useStore((s) => s.showEnvelopes)
  const { setActiveChart, addChart, removeChart, setTool, setHideFailed, setShowEnvelopes } = useStore.getState()
  const [axisOpen, setAxisOpen] = useState<false | 'x' | 'y' | 'both'>(false)
  const [saving, setSaving] = useState(false)
  const chart = charts.find((c) => c.id === activeId) ?? charts[0]
  const saveImage = async () => {
    setSaving(true)
    try {
      const name = `${chartName(chart, (e) => db.prop(e.trim())?.label ?? e)}`.replace(/[^\wÀ-ú ×-]+/g, '').replace(/\s+/g, ' ').trim()
      await saveChartPng(`chart-svg-${chart.id}`, `${name || 'grafico'}.png`)
    } finally {
      setSaving(false)
    }
  }
  const sym = (e: string) => db.prop(e.trim())?.symbol ?? prettyExpr(e, db)

  return (
    <section className="chart-card">
      <div className="chart-tabs">
        {charts.map((c) => (
          <div key={c.id} className={`tab ${c.id === chart.id ? 'active' : ''}`}>
            <button onClick={() => setActiveChart(c.id)}>{chartName(c, sym)}</button>
            {charts.length > 1 && <button className="tab-x" aria-label="Fechar gráfico" onClick={() => removeChart(c.id)}>✕</button>}
          </div>
        ))}
        <button className="tab add" onClick={() => addChart()}>+ gráfico</button>
        <span className="spacer" />
        <div className="toolbar">
          <button className={`tool ${tool === 'select' ? 'on' : ''}`} title="Selecionar, mover e dar zoom (roda do mouse)" aria-label="Selecionar" onClick={() => setTool('select')}><Icon name="pointer" size={16} /></button>
          <button className={`tool ${tool === 'index' ? 'on' : ''}`} title="Linha de índice: clique no gráfico para posicionar" aria-label="Linha de índice" onClick={() => setTool('index')}><Icon name="line" size={16} /></button>
          <button className={`tool ${tool === 'box' ? 'on' : ''}`} title="Seleção por caixa: arraste" aria-label="Seleção por caixa" onClick={() => setTool('box')}><Icon name="box" size={16} /></button>
          <span className="sep" />
          <button className={`tool ${showEnvelopes ? 'on' : ''}`} title="Envoltórias por família" aria-label="Envoltórias por família" onClick={() => setShowEnvelopes(!showEnvelopes)}><Icon name="envelope" size={16} /></button>
          <button className={`tool ${hideFailed ? 'on' : ''}`} title="Ocultar reprovados" aria-label="Ocultar reprovados" onClick={() => setHideFailed(!hideFailed)}><Icon name="eye" size={16} /></button>
          <button className="tool" title="Eixos do gráfico (ou clique direto num eixo)" aria-label="Eixos do gráfico" onClick={() => setAxisOpen('both')}><Icon name="gear" size={16} /></button>
          <button className="tool" title="Salvar imagem do gráfico (PNG)" aria-label="Salvar imagem do gráfico" disabled={saving} onClick={saveImage}><Icon name="camera" size={16} /></button>
        </div>
      </div>
      <AshbyChart key={chart.id} chart={chart} onAxisClick={(a) => setAxisOpen(a)} />
      {axisOpen && <AxisDialog chart={chart} focus={axisOpen} onClose={() => setAxisOpen(false)} />}
    </section>
  )
}

function ResultsTable() {
  const db = useStore((s) => s.db)!
  const sel = useSelection()!
  const selectedId = useStore((s) => s.selectedId)
  const chart = useStore((s) => s.project.charts.find((c) => c.id === s.project.activeChartId) ?? s.project.charts[0])
  const { select, openDatasheet } = useStore.getState()
  const [limit, setLimit] = useState(30)
  const cx = compile(chart.x.expr, db)
  const cy = compile(chart.y.expr, db)
  const rows = sel.ranked.slice(0, limit)
  const sym = (e: string) => db.prop(e.trim())?.symbol ?? prettyExpr(e, db)

  const exportCsv = () => {
    const head = ['Posicao', 'Material', 'Familia', 'Classe', sel.rankReq ? `Indice ${sel.rankReq.expr}` : '', ...db.props.flatMap((p) => [`${p.label} min (${p.unit})`, `${p.label} max (${p.unit})`])]
    const lines = sel.ranked.map((i, k) => {
      const m = db.materials[i]
      return [k + 1, m.name, m.family, m.class, sel.rankValues?.[i]?.mid ?? '', ...m.v.flatMap((r) => (r ? r.map((x) => String(x).replace('.', ',')) : ['', '']))]
        .map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')
    })
    const blob = new Blob(['﻿' + [head.join(';'), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'resultados-matsel.csv'
    a.click()
  }

  return (
    <section className="results">
      <div className="results-head">
        <b>Resultados {sel.rankReq ? 'ranqueados pelo índice' : 'em ordem alfabética'} <span className="muted">({sel.passCount})</span></b>
        <button className="link" onClick={exportCsv}><Icon name="download" size={14} />Exportar CSV</button>
      </div>
      <div className="table-scroll">
        <table className="rt">
          <thead>
            <tr>
              <th style={{ width: '5%' }}>#</th>
              <th style={{ width: '35%' }}>Material</th>
              <th style={{ width: '16%' }}>Grupo</th>
              {sel.rankReq && <th className="num">M = {prettyExpr(sel.rankReq.expr, db)}</th>}
              <th className="num">{sym(chart.x.expr)}</th>
              <th className="num">{sym(chart.y.expr)}</th>
              <th className="num">Cₘ (EUR/kg)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((i, k) => {
              const m = db.materials[i]
              const g = groupDef(groupOf(m))
              const x = evaluate(cx, m, db)
              const y = evaluate(cy, m, db)
              return (
                <tr key={m.id} className={m.id === selectedId ? 'sel' : ''} onClick={() => select(m.id)} onDoubleClick={() => openDatasheet(m.id)}>
                  <td>{k + 1}</td>
                  <td className="name">{m.name}</td>
                  <td><i className="dot" style={{ background: g.color }} />{g.label}</td>
                  {sel.rankReq && <td className="num strong">{fmt(sel.rankValues?.[i]?.mid)}</td>}
                  <td className="num">{x ? fmtRange([x.lo, x.hi]) : '–'}</td>
                  <td className="num">{y ? fmtRange([y.lo, y.hi]) : '–'}</td>
                  <td className="num">{fmtRange(db.value(m, 'Cm'))}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {sel.ranked.length > limit && <button className="link more" onClick={() => setLimit(limit + 50)}>Mostrar mais ({sel.ranked.length - limit} restantes)</button>}
        {sel.ranked.length === 0 && <p className="muted pad">Nenhum material passa em todos os requisitos. Afrouxe algum limite.</p>}
      </div>
    </section>
  )
}

export function SelectionView() {
  return (
    <div className="sel-layout">
      <RequirementsPanel />
      <main className="sel-main">
        <ChartArea />
        <ResultsTable />
      </main>
      <Inspector />
    </div>
  )
}
