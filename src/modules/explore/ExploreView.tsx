import { useMemo, useState } from 'react'
import { useStore, useSelection } from '../../store'
import { classLabel, familyLabel, groupDef, groupOf } from '../../core/labels'
import { fmtRange } from '../../core/format'
import type { MaterialRecord } from '../../core/types'
import { sistemaDe } from '../../core/fases/composicao'
import { FasesPanel } from '../fases/FasesPanel'
import '../fases/fases.css'

/** Seção de texto da ficha, recolhida por padrão: só o título aparece até clicar. */
function TextSection({ title, rows }: { title: string; rows?: [string, string][] }) {
  return (
    <details className="ds-section ds-collapse">
      <summary><h2>{title}</h2><span className="caret" aria-hidden>▸</span></summary>
      {rows?.length ? (
        <table className="ds-table">
          <tbody>
            {rows.map(([k, v], n) => !v ? (
              <tr key={n} className="ds-sub"><th colSpan={3}>{k}</th></tr>
            ) : (
              <tr key={n}>
                <th scope="row">{k}</th>
                <td className="txt" colSpan={2}>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="muted small">Ainda sem dados para este material.</p>}
    </details>
  )
}

export function Datasheet({ m }: { m: MaterialRecord }) {
  const db = useStore((s) => s.db)!
  const compareIds = useStore((s) => s.project.compareIds)
  const sel = useSelection()!
  const { toggleCompare, select, setModule, setDatasheetTab } = useStore.getState()
  const [hideEmpty, setHideEmpty] = useState(true)
  const tab = useStore((s) => s.datasheetTab)
  const groupsOfProps = [...new Set(db.props.map((p) => p.group))]
  const i = db.materials.indexOf(m)
  const g = groupDef(groupOf(m))
  // Só aços/ferros fundidos e ligas de alumínio têm base termodinâmica.
  const sistema = sistemaDe(m)

  return (
    <article className="datasheet">
      <nav className="crumbs">{familyLabel(m.family)} › {classLabel(m.class)}</nav>
      <h1>{m.name}</h1>
      <div className="ds-actions">
        <span className="pill" style={{ background: g.color + '22', color: '#1c2330' }}><i className="dot" style={{ background: g.color }} />{g.label}</span>
        <span className={`pill ${sel.pass[i] ? 'ok' : 'fail'}`}>{sel.pass[i] ? 'Passa nos requisitos do projeto' : 'Não passa nos requisitos do projeto'}</span>
        <span className="spacer" />
        <label className="inline"><input type="checkbox" checked={hideEmpty} onChange={(e) => setHideEmpty(e.target.checked)} />Ocultar sem dados</label>
        <button className="btn" onClick={() => toggleCompare(m.id)}>{compareIds.includes(m.id) ? 'Remover da comparação' : 'Comparar'}</button>
        <button className="btn" onClick={() => { select(m.id); setModule('selection') }}>Ver no gráfico</button>
      </div>
      {sistema && (
        <div className="fs-seg ds-tabs" role="group" aria-label="Seções da ficha">
          <button aria-pressed={tab === 'props'} onClick={() => setDatasheetTab('props')}>Propriedades</button>
          <button aria-pressed={tab === 'fases'} onClick={() => setDatasheetTab('fases')}>Fases</button>
        </div>
      )}
      {sistema && tab === 'fases' ? <FasesPanel key={m.id} m={m} sistema={sistema} /> : <>
      <div className="ds-grid">
        <TextSection title="Informações gerais" rows={m.info} />
        <TextSection title="Composição" rows={m.comp} />
        {groupsOfProps.map((grp) => {
          const props = db.props.map((p, k) => ({ p, v: m.v[k] })).filter((x) => x.p.group === grp && (!hideEmpty || x.v))
          if (!props.length) return null
          return (
            <section key={grp} className="ds-section">
              <h2>{grp}</h2>
              <table className="ds-table">
                <tbody>
                  {props.map(({ p, v }) => (
                    <tr key={p.key}>
                      <th scope="row">{p.label} <small className="muted">{p.symbol}</small></th>
                      <td className="num">{fmtRange(v)}</td>
                      <td className="unit">{p.unit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )
        })}
      </div>
      <p className="muted small">Valores em faixa mínimo – máximo, 3 algarismos significativos.</p>
      </>}
    </article>
  )
}

export function ExploreView() {
  const db = useStore((s) => s.db)!
  const datasheetId = useStore((s) => s.datasheetId)
  const { openDatasheet } = useStore.getState()
  const [q, setQ] = useState('')
  const [fam, setFam] = useState<string>('')
  const [cls, setCls] = useState<string>('')

  const tree = useMemo(() => {
    const t = new Map<string, Map<string, number>>()
    db.materials.forEach((m) => {
      const c = t.get(m.family) ?? new Map()
      c.set(m.class, (c.get(m.class) ?? 0) + 1)
      t.set(m.family, c)
    })
    return t
  }, [db])

  const list = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean)
    return db.materials.filter((m) => (!fam || m.family === fam) && (!cls || m.class === cls) && terms.every((t) => m.name.toLowerCase().includes(t)))
  }, [db, q, fam, cls])

  const current = datasheetId ? db.get(datasheetId) : undefined

  return (
    <div className="explore-layout">
      <aside className="explore-side">
        <input className="search" placeholder="Buscar material (ex.: 7075, PEEK, alumina)" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar material" />
        <div className="tree">
          <button className={!fam ? 'on' : ''} onClick={() => { setFam(''); setCls('') }}>Todos os materiais <span>{db.materials.length}</span></button>
          {[...tree.entries()].map(([f, classes]) => (
            <div key={f}>
              <button className={fam === f && !cls ? 'on fam' : 'fam'} onClick={() => { setFam(f); setCls('') }}>{familyLabel(f)} <span>{[...classes.values()].reduce((a, b) => a + b, 0)}</span></button>
              {fam === f && [...classes.entries()].map(([c, n]) => (
                <button key={c} className={`cls ${cls === c ? 'on' : ''}`} onClick={() => setCls(c)}>{classLabel(c)} <span>{n}</span></button>
              ))}
            </div>
          ))}
        </div>
        <div className="list-count muted small">{list.length} materiais</div>
        <ul className="mat-list">
          {list.slice(0, 400).map((m) => (
            <li key={m.id}><button className={m.id === datasheetId ? 'on' : ''} onClick={() => openDatasheet(m.id)}>
              <i className="dot" style={{ background: groupDef(groupOf(m)).color }} />{m.name}</button></li>
          ))}
          {list.length > 400 && <li className="muted small pad">Refine a busca para ver os outros {list.length - 400}.</li>}
        </ul>
      </aside>
      <main className="explore-main">
        {current ? <Datasheet m={current} /> : (
          <div className="empty big">
            <b>Explore a base de {db.materials.length} materiais</b>
            <p>Escolha uma família à esquerda ou busque pelo nome. A ficha mostra as {db.props.length} propriedades em faixa mínimo – máximo.</p>
          </div>
        )}
      </main>
    </div>
  )
}
