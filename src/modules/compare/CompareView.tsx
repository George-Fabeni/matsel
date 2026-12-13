import { useStore } from '../../store'
import { fmtRange } from '../../core/format'
import { groupDef, groupOf } from '../../core/labels'

export function CompareView() {
  const db = useStore((s) => s.db)!
  const ids = useStore((s) => s.project.compareIds)
  const { toggleCompare, openDatasheet } = useStore.getState()
  const mats = ids.map((id) => db.get(id)).filter((m): m is NonNullable<typeof m> => !!m)
  const groupsOfProps = [...new Set(db.props.map((p) => p.group))]

  if (!mats.length) {
    return (
      <div className="empty big pad">
        <b>Nenhum material na comparação</b>
        <p>Use “Adicionar à comparação” no inspetor ou na ficha de um material. Cabem até 6 lado a lado.</p>
      </div>
    )
  }

  // Destaca o melhor valor de cada linha quando faz sentido (maior para resistências, menor para preço/densidade/CO₂).
  const lowerIsBetter = new Set(['Cm', 'Cv', 'rho', 'CO2', 'Hm', 'water', 'alpha', 'Tmin', 'eta', 'tanD', 'rhoE'])

  return (
    <div className="compare pad">
      <h1>Comparação lado a lado</h1>
      <div className="table-scroll">
        <table className="cmp">
          <thead>
            <tr>
              <th style={{ width: '22%' }}>Propriedade</th>
              {mats.map((m) => (
                <th key={m.id}>
                  <i className="dot" style={{ background: groupDef(groupOf(m)).color }} />
                  <button className="link strong" onClick={() => openDatasheet(m.id)}>{m.name}</button>
                  <button className="icon-btn" aria-label={`Remover ${m.name}`} onClick={() => toggleCompare(m.id)}>✕</button>
                </th>
              ))}
            </tr>
          </thead>
          {groupsOfProps.map((grp) => (
            <tbody key={grp}>
              <tr className="grp"><th colSpan={mats.length + 1}>{grp}</th></tr>
              {db.props.filter((p) => p.group === grp).map((p) => {
                const vals = mats.map((m) => db.value(m, p.key))
                if (vals.every((v) => !v)) return null
                const mids = vals.map((v) => (v ? (v[0] + v[1]) / 2 : NaN))
                const finite = mids.filter(Number.isFinite)
                const best = lowerIsBetter.has(p.key) ? Math.min(...finite) : Math.max(...finite)
                return (
                  <tr key={p.key}>
                    <th scope="row">{p.label} <small className="muted">{p.unit}</small></th>
                    {vals.map((v, k) => <td key={k} className={`num ${mats.length > 1 && mids[k] === best ? 'best' : ''}`}>{fmtRange(v)}</td>)}
                  </tr>
                )
              })}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  )
}
