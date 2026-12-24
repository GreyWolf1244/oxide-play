import type { JSONContent } from '@tiptap/core'
import { db, uid, getKV, type Entry, type Notebook, type Section, type StageId } from '../db'
import { docText, wordCount } from '../render/StaticDoc'
import { todayISO, NOTEBOOK_COLORS } from './meta'
import { toast } from '../components/ui'
import { go } from './router'
import { defaultScope } from './cloud'

export async function createNotebook(name: string, team: string) {
  const n = await db.notebooks.count()
  const nb: Notebook = { id: uid(), name, color: NOTEBOOK_COLORS[n % NOTEBOOK_COLORS.length], team, robot: '', paper: 'letter', orientation: 'portrait', order: n, createdAt: Date.now(), ...defaultScope() }
  await db.notebooks.put(nb)
  await createSection(nb.id, 'General')
  return nb
}
export async function createSection(notebookId: string, name: string) {
  const n = await db.sections.where('notebookId').equals(notebookId).count()
  const s: Section = { id: uid(), notebookId, name, order: n }
  await db.sections.put(s)
  return s
}
export async function createEntry(o: { notebookId: string; sectionId: string; title: string; stage: StageId; doc?: JSONContent; author?: string }) {
  const name = await getKV('name', 'Daniel')
  const sibs = await db.entries.where('sectionId').equals(o.sectionId).toArray()
  const doc = o.doc || { type: 'doc', content: [{ type: 'paragraph' }] }
  const text = docText(doc)
  const e: Entry = {
    id: uid(), notebookId: o.notebookId, sectionId: o.sectionId, title: o.title || 'Untitled entry', date: todayISO(), author: o.author || name, stage: o.stage,
    tags: [], doc, order: sibs.length ? Math.max(...sibs.map(s => s.order)) + 1 : 0, pageCount: 1, words: wordCount(text), text, comments: [], createdAt: Date.now(), updatedAt: Date.now(),
  }
  await db.entries.put(e)
  return e
}
export async function openEntry(id: string) {
  await db.kv.put({ key: 'lastEntryId', value: id })
  go('e/' + id)
}
export async function deleteEntry(e: Entry) {
  await db.entries.update(e.id, { deleted: true })
  toast(`Deleted “${e.title}”`, { label: 'Undo', run: () => db.entries.update(e.id, { deleted: false }) })
}
export async function deleteSection(s: Section) {
  const es = await db.entries.where('sectionId').equals(s.id).toArray()
  await db.sections.delete(s.id)
  await db.entries.bulkUpdate(es.map(e => ({ key: e.id, changes: { deleted: true } })))
  toast(`Deleted section “${s.name}”`, { label: 'Undo', run: async () => { await db.sections.put(s); await db.entries.bulkUpdate(es.map(e => ({ key: e.id, changes: { deleted: !!e.deleted } }))) } })
}
export async function deleteNotebook(nb: Notebook) {
  const secs = await db.sections.where('notebookId').equals(nb.id).toArray()
  const es = await db.entries.where('notebookId').equals(nb.id).toArray()
  await db.transaction('rw', db.notebooks, db.sections, db.entries, async () => {
    await db.notebooks.delete(nb.id); await db.sections.bulkDelete(secs.map(s => s.id)); await db.entries.bulkDelete(es.map(e => e.id))
  })
  toast(`Deleted notebook “${nb.name}”`, { label: 'Undo', run: async () => { await db.notebooks.put(nb); await db.sections.bulkPut(secs); await db.entries.bulkPut(es) } })
}
/** Purge soft-deleted entries older than this session (called on start). */
export async function purgeDeleted() {
  const del = (await db.entries.toArray()).filter(e => e.deleted)
  await db.entries.bulkDelete(del.map(e => e.id))
}
