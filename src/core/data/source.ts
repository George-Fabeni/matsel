import type { Dataset, MaterialRecord, PropertyDef, Range } from '../types'

/**
 * Camada de dados trocável. O resto do app só conhece esta interface,
 * então dá para substituir a base do EduPack por uma base aberta
 * (ou um servidor) escrevendo outra implementação.
 */
export interface DataSource {
  id: string
  label: string
  load(): Promise<Dataset>
}

export class JsonUrlSource implements DataSource {
  id: string
  label: string
  private url: string
  constructor(id: string, label: string, url: string) {
    this.id = id
    this.label = label
    this.url = url
  }
  async load(): Promise<Dataset> {
    const res = await fetch(this.url)
    if (!res.ok) throw new Error(`Não foi possível carregar ${this.url} (${res.status})`)
    return (await res.json()) as Dataset
  }
}

/** Fontes disponíveis. Para adicionar uma base nova, registre aqui. */
export const dataSources: DataSource[] = [
  new JsonUrlSource('edupack-l3', 'EduPack 2020 Level 3 (uso pessoal)', `${import.meta.env.BASE_URL}data/dataset.json`),
]

/** Dataset indexado para consultas rápidas. */
export class MaterialDB {
  readonly dataset: Dataset
  readonly props: PropertyDef[]
  readonly materials: MaterialRecord[]
  private propIndex = new Map<string, number>()
  private byId = new Map<string, MaterialRecord>()

  constructor(ds: Dataset) {
    this.dataset = ds
    this.props = ds.properties
    this.materials = ds.materials
    ds.properties.forEach((p, i) => this.propIndex.set(p.key, i))
    ds.materials.forEach((m) => this.byId.set(m.id, m))
  }

  prop(key: string): PropertyDef | undefined {
    const i = this.propIndex.get(key)
    return i === undefined ? undefined : this.props[i]
  }

  value(m: MaterialRecord, key: string): Range | null {
    const i = this.propIndex.get(key)
    return i === undefined ? null : m.v[i]
  }

  get(id: string): MaterialRecord | undefined {
    return this.byId.get(id)
  }

  hasProp(key: string): boolean {
    return this.propIndex.has(key)
  }
}
