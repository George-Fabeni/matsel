import { useState } from 'react'
import { useStore } from '../../store'
import { PropertySelect } from '../../components/PropertySelect'
import type { Axis, ChartDef, IndexRequirement } from '../../core/types'

function AxisEditor({ label, axis, onChange, focused }: { label: string; axis: Axis; onChange: (a: Axis) => void; focused?: boolean }) {
  return (
    <fieldset className={`axis-ed ${focused ? 'focused' : ''}`}>
      <legend>{label}</legend>
      <label>Propriedade ou expressão</label>
      <PropertySelect value={axis.expr} onChange={(expr) => onChange({ ...axis, expr })} />
      <label>Título (opcional)</label>
      <input value={axis.title ?? ''} placeholder="automático" onChange={(e) => onChange({ ...axis, title: e.target.value || undefined })} />
      <div className="row">
        <label className="inline"><input type="radio" checked={axis.log} onChange={() => onChange({ ...axis, log: true })} />Logarítmico</label>
        <label className="inline"><input type="radio" checked={!axis.log} onChange={() => onChange({ ...axis, log: false })} />Linear</label>
      </div>
    </fieldset>
  )
}

export function AxisDialog({ chart, onClose, focus = 'both' }: { chart: ChartDef; onClose: () => void; focus?: 'x' | 'y' | 'both' }) {
  const { updateChart } = useStore.getState()
  const idx = useStore((s) => s.project.requirements.find((r): r is IndexRequirement => r.kind === 'index' && r.enabled))
  const [x, setX] = useState(chart.x)
  const [y, setY] = useState(chart.y)

  return (
    <div className="modal-bg" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal" role="dialog" aria-label="Eixos do gráfico">
        <div className="modal-head"><h2>Eixos do gráfico</h2><button className="icon-btn" aria-label="Fechar" onClick={onClose}>✕</button></div>
        {idx?.chartX && idx.chartY && (
          <button className="btn small" onClick={() => { setX({ expr: idx.chartX!, log: true }); setY({ expr: idx.chartY!, log: true }) }}>
            Usar os eixos do índice atual (a linha do índice fica reta)
          </button>
        )}
        <div className="axis-grid">
          <AxisEditor label="Eixo X" axis={x} onChange={setX} focused={focus === 'x'} />
          <AxisEditor label="Eixo Y" axis={y} onChange={setY} focused={focus === 'y'} />
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>Cancelar</button>
          <button className="btn primary" onClick={() => { updateChart(chart.id, { x, y }); onClose() }}>Aplicar</button>
        </div>
      </div>
    </div>
  )
}
