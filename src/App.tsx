import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore, downloadProject, newProject } from './store'
import { dataSources, MaterialDB } from './core/data/source'
import { loadStoredDataset, readDatasetFile, storeDataset } from './core/data/localStore'
import { modules } from './modules/registry'
import { Wizard } from './modules/selection/Wizard'
import { Icon } from './components/Icon'
import { groupDef, groupOf } from './core/labels'
import type { Project } from './core/types'
import './App.css'

interface Hit { kind: string; label: string; color?: string; run: () => void }

function SearchBox() {
  const db = useStore((s) => s.db)
  const { openDatasheet, setModule } = useStore.getState()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        ref.current?.focus()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const hits = useMemo<Hit[]>(() => {
    if (!db || q.trim().length < 2) return []
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean)
    const mats = db.materials.filter((m) => terms.every((t) => m.name.toLowerCase().includes(t))).slice(0, 8)
    const mods = modules.filter((m) => m.label.toLowerCase().includes(q.toLowerCase()))
    return [
      ...mods.map((m) => ({ kind: 'Módulo', label: m.label, run: () => setModule(m.id) })),
      ...mats.map((m) => ({ kind: 'Material', label: m.name, color: groupDef(groupOf(m)).color, run: () => openDatasheet(m.id) })),
    ]
  }, [q, db, openDatasheet, setModule])

  return (
    <div className="search-box">
      <Icon name="search" size={16} />
      <input ref={ref} value={q} placeholder="Buscar material ou módulo   (Ctrl+K)" aria-label="Buscar"
        onChange={(e) => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && hits[0]) { hits[0].run(); setOpen(false); setQ('') }
          if (e.key === 'Escape') setOpen(false)
        }} />
      {open && hits.length > 0 && (
        <div className="search-pop">
          {hits.map((h, k) => (
            <button key={k} onMouseDown={() => { h.run(); setQ(''); setOpen(false) }}>
              <span className="kind">{h.kind}</span>
              {h.color && <i className="dot" style={{ background: h.color }} />}
              {h.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Header() {
  const project = useStore((s) => s.project)
  const db = useStore((s) => s.db)
  const { renameProject, setProject } = useStore.getState()
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <header className="topbar">
      <div className="brand"><span className="logo"><Icon name="logo" size={22} /></span>MatSel</div>
      <input className="proj-name" value={project.name} onChange={(e) => renameProject(e.target.value)} aria-label="Nome do projeto" />
      <SearchBox />
      <span className="muted small hide-sm">{db ? `${db.materials.length} materiais` : ''}</span>
      <div className="top-actions">
        <button className="btn small" onClick={() => { if (confirm('Começar um projeto novo? Exporte o atual com Salvar se quiser guardá-lo.')) setProject(newProject()) }}><Icon name="file" size={15} />Novo</button>
        <button className="btn small" onClick={() => fileRef.current?.click()}><Icon name="open" size={15} />Abrir</button>
        <button className="btn small" onClick={() => downloadProject(project)}><Icon name="save" size={15} />Salvar</button>
        <input ref={fileRef} type="file" accept=".json" hidden onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          try {
            const p = JSON.parse(await f.text()) as Project
            if (p.version !== 1 || !Array.isArray(p.requirements) || !p.charts?.length) throw new Error()
            setProject(p)
          } catch {
            alert('Arquivo de projeto inválido.')
          }
          e.target.value = ''
        }} />
      </div>
    </header>
  )
}

/** Tela inicial quando o site não traz base embutida: o usuário escolhe o arquivo da base. */
function ImportDataset({ error }: { error: string }) {
  const { setDb, setLoadError } = useStore.getState()
  const [busy, setBusy] = useState(false)
  const onFile = async (f?: File) => {
    if (!f) return
    setBusy(true)
    try {
      const ds = await readDatasetFile(f)
      await storeDataset(ds)
      setLoadError(null)
      setDb(new MaterialDB(ds))
    } catch (e) {
      setLoadError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="empty big pad import-ds">
      <b>Escolha a base de materiais</b>
      <p>Este site não traz dados de materiais embutidos. Abra o arquivo da base (<code>dataset.json</code>); ele fica guardado só neste navegador.</p>
      <label className="btn primary">
        {busy ? 'Carregando…' : 'Abrir arquivo da base'}
        <input type="file" accept=".json,application/json" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {error && <p className="err">{error}</p>}
    </div>
  )
}

export default function App() {
  const db = useStore((s) => s.db)
  const loadError = useStore((s) => s.loadError)
  const active = useStore((s) => s.module)
  const wizardOpen = useStore((s) => s.wizardOpen)
  const { setDb, setLoadError, setModule } = useStore.getState()

  useEffect(() => {
    // 1º a base embutida no site; se não houver, a que o usuário importou neste navegador.
    dataSources[0].load()
      .then((ds) => setDb(new MaterialDB(ds)))
      .catch(async () => {
        const stored = await loadStoredDataset()
        if (stored) setDb(new MaterialDB(stored))
        else setLoadError('none')
      })
  }, [setDb, setLoadError])

  const mod = modules.find((m) => m.id === active) ?? modules[0]

  return (
    <div className="app">
      <Header />
      <div className="body">
        <nav className="rail" aria-label="Módulos">
          {modules.map((m) => (
            <button key={m.id} className={m.id === active ? 'on' : ''} onClick={() => setModule(m.id)} title={m.label} aria-label={m.label}>
              <Icon name={m.icon} size={20} />
              <span>{m.label}</span>
            </button>
          ))}
        </nav>
        <div className="module">
          {loadError ? (
            <ImportDataset error={loadError === 'none' ? '' : loadError} />
          ) : !db ? (
            <div className="empty big pad"><b>Carregando a base de materiais…</b></div>
          ) : (
            <mod.View />
          )}
        </div>
      </div>
      {db && wizardOpen && <Wizard />}
    </div>
  )
}
