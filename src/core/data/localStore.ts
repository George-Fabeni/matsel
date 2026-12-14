import type { Dataset } from '../types'

/**
 * Base de materiais importada pelo próprio usuário, guardada no navegador (IndexedDB).
 * Usada quando o site é publicado sem a base embutida.
 */
const DB_NAME = 'matsel'
const STORE = 'dataset'
const KEY = 'current'

function open(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => ok(req.result)
    req.onerror = () => fail(req.error)
  })
}

export async function loadStoredDataset(): Promise<Dataset | null> {
  try {
    const db = await open()
    return await new Promise((ok) => {
      const req = db.transaction(STORE).objectStore(STORE).get(KEY)
      req.onsuccess = () => ok((req.result as Dataset) ?? null)
      req.onerror = () => ok(null)
    })
  } catch {
    return null
  }
}

export async function storeDataset(ds: Dataset | null): Promise<void> {
  const db = await open()
  await new Promise<void>((ok, fail) => {
    const tx = db.transaction(STORE, 'readwrite')
    if (ds) tx.objectStore(STORE).put(ds, KEY)
    else tx.objectStore(STORE).delete(KEY)
    tx.oncomplete = () => ok()
    tx.onerror = () => fail(tx.error)
  })
}

/** Lê e confere um arquivo dataset.json escolhido pelo usuário. */
export async function readDatasetFile(file: File): Promise<Dataset> {
  const ds = JSON.parse(await file.text()) as Dataset
  if (!Array.isArray(ds?.properties) || !Array.isArray(ds?.materials) || !ds.materials.length) {
    throw new Error('O arquivo não parece uma base do MatSel (faltam "properties" ou "materials").')
  }
  return ds
}
