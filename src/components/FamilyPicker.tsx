import { useMemo, useState } from 'react'
import { useStore } from '../store'
import { classLabel, familyLabel } from '../core/labels'
import { classKey } from '../core/types'

/**
 * Escolha de famílias e subclasses. Clicar numa família marca a família inteira e abre
 * as subclasses (todas marcadas), que podem ser desmarcadas uma a uma.
 * value = lista de "família|classe" aceitas; vazio = nenhuma restrição.
 */
export function FamilyPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const db = useStore((s) => s.db)!
  const [open, setOpen] = useState<Set<string>>(() => new Set())

  const tree = useMemo(() => {
    const t = new Map<string, Map<string, number>>()
    db.materials.forEach((m) => {
      const c = t.get(m.family) ?? new Map<string, number>()
      c.set(m.class, (c.get(m.class) ?? 0) + 1)
      t.set(m.family, c)
    })
    return t
  }, [db])

  const sel = new Set(value)
  const toggleOpen = (f: string) => {
    const n = new Set(open)
    if (n.has(f)) n.delete(f)
    else n.add(f)
    setOpen(n)
  }

  return (
    <div className="fam-picker">
      {[...tree.entries()].map(([fam, classes]) => {
        const keys = [...classes.keys()].map((c) => classKey(fam, c))
        const on = keys.filter((k) => sel.has(k)).length
        const state = on === 0 ? 'none' : on === keys.length ? 'all' : 'some'
        const total = [...classes.values()].reduce((a, b) => a + b, 0)
        const isOpen = open.has(fam)
        return (
          <div key={fam} className={`fam ${state}`}>
            <div className="fam-row">
              <input type="checkbox" aria-label={familyLabel(fam)} checked={state === 'all'}
                ref={(el) => { if (el) el.indeterminate = state === 'some' }}
                onChange={() => {
                  const rest = value.filter((k) => !keys.includes(k))
                  onChange(state === 'all' ? rest : [...rest, ...keys])
                  if (state !== 'all' && !isOpen) toggleOpen(fam)
                }} />
              <button className="fam-name" onClick={() => {
                // Clicar no nome: seleciona a família inteira (se ainda não estiver) e abre as subclasses.
                if (state === 'none') onChange([...value, ...keys])
                toggleOpen(fam)
              }}>
                {familyLabel(fam)} <span className="muted">{total}</span>
                <span className="caret">{isOpen ? '▾' : '▸'}</span>
              </button>
            </div>
            {isOpen && (
              <div className="fam-classes">
                {[...classes.entries()].map(([c, n]) => {
                  const k = classKey(fam, c)
                  return (
                    <label key={k} className="cls-row">
                      <input type="checkbox" checked={sel.has(k)} onChange={() => onChange(sel.has(k) ? value.filter((x) => x !== k) : [...value, k])} />
                      {classLabel(c)} <span className="muted">{n}</span>
                    </label>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
      <div className="row">
        <button className="link" onClick={() => onChange([])}>Limpar (aceitar todas)</button>
      </div>
    </div>
  )
}

/** Subclasses padrão para peças: tudo menos fibras soltas e fluidos. */
export function defaultClasses(materials: { family: string; class: string }[]): string[] {
  const out = new Set<string>()
  materials.forEach((m) => {
    if (m.family !== 'Fibers and particulates' && m.family !== 'Liquids and gases') out.add(classKey(m.family, m.class))
  })
  return [...out]
}
