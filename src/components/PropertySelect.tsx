import { useState } from 'react'
import { useStore } from '../store'
import { compile } from '../core/expr'

/** Escolhe uma propriedade da base ou digita uma expressão (ex.: E^(1/3)/rho). */
export function PropertySelect({ value, onChange, id }: { value: string; onChange: (expr: string) => void; id?: string }) {
  const db = useStore((s) => s.db)!
  const isProp = db.hasProp(value.trim())
  const [custom, setCustom] = useState(!isProp && value !== '')
  const [text, setText] = useState(value)
  const groups = [...new Set(db.props.map((p) => p.group))]
  const err = custom && text ? compile(text, db).error : undefined

  return (
    <div className="prop-select">
      <select id={id} value={custom ? '__custom' : value} onChange={(e) => {
        if (e.target.value === '__custom') {
          setCustom(true)
          setText(isProp ? value : text)
        } else {
          setCustom(false)
          onChange(e.target.value)
        }
      }}>
        {!isProp && !custom && <option value={value}>{value || 'Escolha…'}</option>}
        {groups.map((g) => (
          <optgroup key={g} label={g}>
            {db.props.filter((p) => p.group === g).map((p) => (
              <option key={p.key} value={p.key}>{p.label}{p.unit ? ` (${p.unit})` : ''}</option>
            ))}
          </optgroup>
        ))}
        <option value="__custom">Expressão personalizada…</option>
      </select>
      {custom && (
        <>
          <input value={text} placeholder="ex.: E^(1/3)/rho" aria-label="Expressão"
            onChange={(e) => setText(e.target.value)}
            onBlur={() => { if (!compile(text, db).error) onChange(text) }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !compile(text, db).error) onChange(text) }} />
          {err ? <small className="error">{err}</small> : <small className="muted">Símbolos: {db.props.slice(0, 8).map((p) => p.key).join(', ')}… · + − * / ^ ( )</small>}
        </>
      )}
    </div>
  )
}
