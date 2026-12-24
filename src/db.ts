import Dexie, { type Table } from 'dexie'
import type { JSONContent } from '@tiptap/core'

export type StageId = 'identify' | 'brainstorm' | 'select' | 'build' | 'test' | 'iterate'
export type PaperId = 'letter' | 'a4' | 'legal' | 'a5'

export interface Notebook {
  id: string
  name: string
  color: string
  team: string
  robot: string
  paper: PaperId
  orientation: 'portrait' | 'landscape'
  order: number
  createdAt: number
  demo?: boolean
  /** 'cloud' = synced to the signed-in account (personal when teamId is empty, else shared with that team) */
  scope?: 'local' | 'cloud'
  teamId?: string | null
  ownerId?: string
}
export interface Section {
  id: string
  notebookId: string
  name: string
  order: number
  collapsed?: boolean
  demo?: boolean
}
export interface Comment {
  id: string
  text: string
  quote: string
  resolved: boolean
  at: number
}
export interface Entry {
  id: string
  notebookId: string
  sectionId: string
  title: string
  date: string // yyyy-mm-dd
  author: string
  stage: StageId
  tags: string[]
  doc: JSONContent
  order: number
  pageCount: number
  words: number
  text: string
  comments: Comment[]
  createdAt: number
  updatedAt: number
  deleted?: boolean
  demo?: boolean
}
export interface Snapshot { id: string; entryId: string; at: number; title: string; doc: JSONContent; reason: string }
export interface Asset { id: string; blob: Blob; type: string; name: string; w: number; h: number; demo?: boolean }
export interface Hero { id: string; blob: Blob; order: number; createdAt: number }
export interface Template { id: string; name: string; stage: StageId | ''; description: string; doc: JSONContent; createdAt: number }
export interface Preset { id: string; name: string; settings: any; createdAt: number }
export interface KV { key: string; value: any }
/** Sync bookkeeping: what this device last sent to / got from the cloud for one row ('entries:<id>'). */
export interface SyncMeta { key: string; hash: string; at: string | null; path?: string }

class GraphiteDB extends Dexie {
  notebooks!: Table<Notebook, string>
  sections!: Table<Section, string>
  entries!: Table<Entry, string>
  snapshots!: Table<Snapshot, string>
  assets!: Table<Asset, string>
  heroes!: Table<Hero, string>
  templates!: Table<Template, string>
  presets!: Table<Preset, string>
  kv!: Table<KV, string>
  syncmeta!: Table<SyncMeta, string>
  constructor() {
    super('graphite')
    this.version(1).stores({
      notebooks: 'id, order',
      sections: 'id, notebookId, order',
      entries: 'id, notebookId, sectionId, updatedAt, stage, date',
      snapshots: 'id, entryId, at',
      assets: 'id',
      heroes: 'id, order',
      templates: 'id',
      presets: 'id',
      kv: 'key',
    })
    this.version(2).stores({ syncmeta: 'key' })
  }
}

export const db = new GraphiteDB()

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

export async function getKV<T = any>(key: string, fallback: T): Promise<T> {
  const r = await db.kv.get(key)
  return r ? (r.value as T) : fallback
}
export const setKV = (key: string, value: any) => db.kv.put({ key, value })

/** Entries of a notebook in reading order (section order, then entry order). */
export async function orderedEntries(notebookId: string): Promise<Entry[]> {
  const secs = (await db.sections.where('notebookId').equals(notebookId).toArray()).sort((a, b) => a.order - b.order)
  const all = (await db.entries.where('notebookId').equals(notebookId).toArray()).filter(e => !e.deleted)
  const out: Entry[] = []
  for (const s of secs) out.push(...all.filter(e => e.sectionId === s.id).sort((a, b) => a.order - b.order))
  return out
}

/** Entry number (1-based) and first page number inside its notebook. */
export function entryPosition(list: Entry[], id: string) {
  let page = 1
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) return { entryNo: i + 1, firstPage: page }
    page += Math.max(1, list[i].pageCount || 1)
  }
  return { entryNo: list.length + 1, firstPage: page }
}
