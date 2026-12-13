import { useStore } from '../../store'
import { fmt } from '../../core/format'

/** Esboço do módulo Eco: compara a pegada de produção dos materiais na comparação. */
export function EcoView() {
  const db = useStore((s) => s.db)!
  const ids = useStore((s) => s.project.compareIds)
  const mats = ids.map((id) => db.get(id)).filter((m): m is NonNullable<typeof m> => !!m)
  const mid = (r: [number, number] | null) => (r ? (r[0] + r[1]) / 2 : NaN)
  const max = Math.max(1, ...mats.map((m) => mid(db.value(m, 'CO2'))).filter(Number.isFinite))

  return (
    <div className="pad eco">
      <h1>Eco (em construção)</h1>
      <p className="muted">Primeira versão: pegada de CO₂, energia e água na produção primária, por kg, dos materiais da comparação. A auditoria completa do produto (fabricação, transporte, uso e fim de vida) entra numa próxima etapa.</p>
      {!mats.length && <p>Adicione materiais à comparação para vê-los aqui.</p>}
      {mats.map((m) => {
        const co2 = mid(db.value(m, 'CO2'))
        return (
          <div key={m.id} className="eco-row">
            <span className="name">{m.name}</span>
            <div className="pv-bar"><div style={{ width: `${Math.max(2, (co2 / max) * 100)}%` }} /></div>
            <span className="num">{fmt(co2)} kg CO₂/kg</span>
            <span className="num muted">{fmt(mid(db.value(m, 'Hm')))} MJ/kg</span>
            <span className="num muted">{fmt(mid(db.value(m, 'water')))} l/kg</span>
          </div>
        )
      })}
    </div>
  )
}
