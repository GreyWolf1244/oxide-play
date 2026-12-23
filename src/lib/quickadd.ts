/* Home "Quick add": append a note or an image to an entry, under one of its divisions.
   Works directly on the stored TipTap JSON (no editor needed), so it is local and offline. */
import type { JSONContent } from '@tiptap/core'
import { db, getKV, setKV, type Entry } from '../db'
import { docText, wordCount } from '../render/StaticDoc'
import { todayISO, fmtDate } from './meta'

export const END = '__end__'
export interface Div { name: string; color: string; index: number }

export function divisionsOf(doc: JSONContent | undefined): Div[] {
  return (doc?.content || []).flatMap((n, index) => (n.type === 'division' ? [{ name: n.attrs?.name || 'Division', color: n.attrs?.color || '', index }] : []))
}

const isEmptyPara = (n: JSONContent) => n.type === 'paragraph' && !(n.content || []).some(c => (c.type === 'text' ? (c.text || '').trim() : true))

/** Where new content goes: the end of the chosen division's content (just before the
    next division), or the end of the page. Skips trailing empty paragraphs, and at the
    very end of the page lands above the signature lines. */
export function insertIndex(doc: JSONContent, divName: string): number {
  const c = doc.content || []
  const divs = divisionsOf(doc)
  let start: number, end: number
  const d = divName === END ? null : divs.find(x => x.name === divName)
  if (d) {
    start = d.index + 1
    const next = divs.find(x => x.index > d.index)
    end = next ? next.index : c.length
  } else {
    start = divs.length ? divs[divs.length - 1].index + 1 : 0
    end = c.length
  }
  const atDocEnd = end === c.length
  const back = () => { while (end > start && isEmptyPara(c[end - 1])) end-- }
  back()
  if (atDocEnd && end > start && c[end - 1].type === 'signature') { end--; back() }
  return end
}

function stamp(entry: Entry) {
  const now = new Date()
  const t = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return entry.date === todayISO() ? t : `${fmtDate(todayISO())} · ${t}`
}

export function noteNodes(text: string, entry: Entry): JSONContent[] {
  const lines = text.replace(/\r/g, '').split('\n')
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
  return lines.map((ln, i) => {
    const content: JSONContent[] = []
    if (i === 0) content.push({ type: 'text', text: stamp(entry), marks: [{ type: 'qtime' }] }, { type: 'text', text: ' ' })
    if (ln) content.push({ type: 'text', text: ln })
    return { type: 'paragraph', content: content.length ? content : undefined }
  })
}

export function imageNode(a: { id: string; w: number; h: number }, caption: string): JSONContent {
  return { type: 'figure', attrs: { assetId: a.id, w: a.w, h: a.h, crop: null, shapes: [], width: 70, caption: caption.trim() } }
}

export interface AddResult { entry: Entry; index: number; undo: () => Promise<boolean> }

export async function quickAdd(entryId: string, nodes: JSONContent[], divName: string): Promise<AddResult> {
  const entry = await db.entries.get(entryId)
  if (!entry) throw new Error('Entry not found')
  const prev = { doc: entry.doc, text: entry.text, words: entry.words, updatedAt: entry.updatedAt }
  const doc: JSONContent = JSON.parse(JSON.stringify(entry.doc || { type: 'doc', content: [] }))
  doc.content = doc.content || []
  const index = insertIndex(doc, divName)
  doc.content.splice(index, 0, ...nodes)
  const text = docText(doc)
  const at = Date.now()
  await db.entries.update(entryId, { doc, text, words: wordCount(text), updatedAt: at })
  await setKV('lastEntryId', entryId)
  await setKV('qaDiv:' + entryId, divName)
  const sig = nodes.map(n => JSON.stringify(n))
  const undo = async () => {
    const cur = await db.entries.get(entryId)
    if (!cur) return false
    if (cur.updatedAt === at) { await db.entries.update(entryId, prev); return true }
    // edited since: remove just the added blocks
    const content = [...(cur.doc.content || [])]
    const i = content.findIndex((_, k) => sig.every((s, j) => content[k + j] && JSON.stringify(content[k + j]) === s))
    if (i < 0) return false
    content.splice(i, nodes.length)
    const d2 = { ...cur.doc, content }
    const t2 = docText(d2)
    await db.entries.update(entryId, { doc: d2, text: t2, words: wordCount(t2), updatedAt: Date.now() })
    return true
  }
  return { entry: { ...entry, doc }, index, undo }
}

/** Target entry: an entry dated today in the current notebook, else the last one used. */
export function pickTarget(entries: Entry[], currentNbId: string | undefined, lastId: string | undefined): Entry | undefined {
  const today = todayISO()
  const todays = entries.filter(e => e.date === today && (!currentNbId || e.notebookId === currentNbId)).sort((a, b) => b.updatedAt - a.updatedAt)
  if (todays.length) return todays[0]
  return entries.find(e => e.id === lastId) || [...entries].sort((a, b) => b.updatedAt - a.updatedAt)[0]
}

export const rememberedDivision = (entryId: string) => getKV<string>('qaDiv:' + entryId, END)

/** Ask the editor to scroll to a block after "Open". */
export const setJump = (entryId: string, index: number) => sessionStorage.setItem('gx-jump', JSON.stringify({ entryId, index }))
export function takeJump(entryId: string): number | null {
  try {
    const j = JSON.parse(sessionStorage.getItem('gx-jump') || 'null')
    if (j?.entryId !== entryId) return null
    sessionStorage.removeItem('gx-jump')
    return j.index
  } catch { return null }
}
