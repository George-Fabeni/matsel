import { create } from 'zustand'
import { MaterialDB } from './core/data/source'
import { runSelection, type SelectionResult } from './core/selection'
import type { ChartDef, Project, Requirement } from './core/types'
import { uid } from './core/format'

export type ChartTool = 'select' | 'index' | 'box'

const STORAGE_KEY = 'matsel.project.v1'

export function newProject(): Project {
  const id = uid()
  return {
    version: 1,
    name: 'Projeto sem título',
    requirements: [],
    charts: [{ id, x: { expr: 'rho', log: true }, y: { expr: 'E', log: true } }],
    activeChartId: id,
    compareIds: [],
  }
}

function loadSaved(): Project {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const p = JSON.parse(raw) as Project
      if (p.version === 1 && p.charts?.length) return p
    }
  } catch {
    /* projeto salvo inválido: começa um novo */
  }
  return newProject()
}

interface State {
  db: MaterialDB | null
  loadError: string | null
  module: string
  project: Project
  selectedId: string | null
  datasheetId: string | null
  datasheetTab: 'props' | 'fases'
  wizardOpen: boolean
  tool: ChartTool
  hideFailed: boolean
  showEnvelopes: boolean

  setDb(db: MaterialDB): void
  setLoadError(e: string | null): void
  setModule(id: string): void
  setProject(p: Project): void
  renameProject(name: string): void
  addRequirement(r: Requirement): void
  updateRequirement(id: string, patch: Partial<Requirement>): void
  removeRequirement(id: string): void
  moveRequirement(id: string, dir: -1 | 1): void
  replaceRequirements(rs: Requirement[]): void
  addChart(c?: Partial<ChartDef>): string
  updateChart(id: string, patch: Partial<ChartDef>): void
  removeChart(id: string): void
  setActiveChart(id: string): void
  select(id: string | null): void
  openDatasheet(id: string): void
  setDatasheetTab(t: 'props' | 'fases'): void
  toggleCompare(id: string): void
  setWizard(open: boolean): void
  setTool(t: ChartTool): void
  setHideFailed(v: boolean): void
  setShowEnvelopes(v: boolean): void
}

export const useStore = create<State>((set, get) => {
  const patchProject = (fn: (p: Project) => Project) => set({ project: fn(get().project) })
  return {
    db: null,
    loadError: null,
    module: 'selection',
    project: loadSaved(),
    selectedId: null,
    datasheetId: null,
    datasheetTab: 'props',
    wizardOpen: false,
    tool: 'select',
    hideFailed: false,
    showEnvelopes: true,

    setDb: (db) => set({ db }),
    setLoadError: (loadError) => set({ loadError }),
    setModule: (module) => set({ module }),
    setProject: (project) => set({ project, selectedId: null }),
    renameProject: (name) => patchProject((p) => ({ ...p, name })),
    addRequirement: (r) => patchProject((p) => ({ ...p, requirements: [...p.requirements, r] })),
    updateRequirement: (id, patch) =>
      patchProject((p) => ({
        ...p,
        requirements: p.requirements.map((r) => (r.id === id ? ({ ...r, ...patch } as Requirement) : r)),
      })),
    removeRequirement: (id) => patchProject((p) => ({ ...p, requirements: p.requirements.filter((r) => r.id !== id) })),
    moveRequirement: (id, dir) =>
      patchProject((p) => {
        const rs = [...p.requirements]
        const i = rs.findIndex((r) => r.id === id)
        const j = i + dir
        if (i < 0 || j < 0 || j >= rs.length) return p
        ;[rs[i], rs[j]] = [rs[j], rs[i]]
        return { ...p, requirements: rs }
      }),
    replaceRequirements: (rs) => patchProject((p) => ({ ...p, requirements: rs })),
    addChart: (c) => {
      const id = uid()
      patchProject((p) => ({
        ...p,
        charts: [...p.charts, { id, x: c?.x ?? { expr: 'Cm', log: true }, y: c?.y ?? { expr: 'sy', log: true } }],
        activeChartId: id,
      }))
      return id
    },
    updateChart: (id, patch) =>
      patchProject((p) => ({ ...p, charts: p.charts.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
    removeChart: (id) =>
      patchProject((p) => {
        if (p.charts.length <= 1) return p
        const charts = p.charts.filter((c) => c.id !== id)
        return {
          ...p,
          charts,
          activeChartId: p.activeChartId === id ? charts[0].id : p.activeChartId,
          requirements: p.requirements.filter((r) => !((r.kind === 'box' || r.kind === 'line') && r.chartId === id)),
        }
      }),
    setActiveChart: (activeChartId) => patchProject((p) => ({ ...p, activeChartId })),
    select: (selectedId) => set({ selectedId }),
    openDatasheet: (id) => set({ datasheetId: id, selectedId: id, module: 'explore' }),
    setDatasheetTab: (datasheetTab) => set({ datasheetTab }),
    toggleCompare: (id) =>
      patchProject((p) => ({
        ...p,
        compareIds: p.compareIds.includes(id) ? p.compareIds.filter((x) => x !== id) : [...p.compareIds, id].slice(-6),
      })),
    setWizard: (wizardOpen) => set({ wizardOpen }),
    setTool: (tool) => set({ tool }),
    setHideFailed: (hideFailed) => set({ hideFailed }),
    setShowEnvelopes: (showEnvelopes) => set({ showEnvelopes }),
  }
})

// Salva o projeto automaticamente no navegador.
useStore.subscribe((s, prev) => {
  if (s.project !== prev.project) localStorage.setItem(STORAGE_KEY, JSON.stringify(s.project))
})

// O resultado da seleção é calculado uma vez por lista de requisitos e compartilhado.
let lastReqs: Requirement[] | null = null
let lastDb: MaterialDB | null = null
let lastResult: SelectionResult | null = null
export function useSelection(): SelectionResult | null {
  const db = useStore((s) => s.db)
  const reqs = useStore((s) => s.project.requirements)
  if (!db) return null
  if (reqs !== lastReqs || db !== lastDb || !lastResult) {
    lastResult = runSelection(reqs, db)
    lastReqs = reqs
    lastDb = db
  }
  return lastResult
}

export function downloadProject(p: Project) {
  const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${p.name.replace(/[^\w\- ]+/g, '') || 'projeto'}.matsel.json`
  a.click()
  URL.revokeObjectURL(a.href)
}
