import type { JSONContent } from '@tiptap/core'
import type { Entry, Notebook, Section } from '../db'
import { roman } from '../lib/meta'
import { parseRange, type PrintSettings, type PrintScope } from './settings'

export type Unit = { kind: 'head' } | { kind: 'block'; node: JSONContent } | { kind: 'comments' }
export interface Measured { top: number; bottom: number }

export function unitsFor(entry: Entry, s: PrintSettings): Unit[] {
  const u: Unit[] = [{ kind: 'head' }]
  for (const n of entry.doc.content || []) if (!n.attrs?.hideInPrint) u.push({ kind: 'block', node: n })
  if (s.showComments && entry.comments.length) u.push({ kind: 'comments' })
  return u
}

/** Split an entry's measured units into pages of content height C. */
export function paginateUnits(units: Unit[], m: Measured[], C: number) {
  const pages: { idx: number[]; fit: number }[] = []
  let cur: number[] = [], origin = 0, force = false
  for (let i = 0; i < units.length; i++) {
    const u = units[i]
    if (!m[i]) continue
    const node = u.kind === 'block' ? u.node : null
    if (node?.type === 'pageBreak') { force = true; continue }
    const top = m[i].top, bottom = m[i].bottom
    let check = bottom
    if ((node?.attrs?.keepWithNext || node?.type === 'division') && m[i + 1]) check = Math.max(bottom, m[i + 1].bottom)
    const notFirst = cur.length > 0
    if (notFirst && (force || node?.attrs?.breakBefore || check - origin > C + 0.5)) { pages.push({ idx: cur, fit: 1 }); cur = []; origin = top }
    if (!cur.length) origin = top
    cur.push(i)
    force = false
  }
  if (cur.length) pages.push({ idx: cur, fit: 1 })
  // a single block taller than the page is scaled down to fit
  for (const p of pages) {
    const first = m[p.idx[0]], last = m[p.idx[p.idx.length - 1]]
    const h = last.bottom - first.top
    if (h > C) p.fit = C / h
  }
  return pages.length ? pages : [{ idx: [0], fit: 1 }]
}

export type PageDesc =
  | { kind: 'cover' }
  | { kind: 'toc'; rows: TocRow[]; first: boolean }
  | { kind: 'divider'; section: Section; sectionNo: number; entryCount: number; pageCount: number }
  | { kind: 'blank' }
  | { kind: 'body'; entry: Entry; section: Section; entryNo: number; idx: number[]; fit: number; units: Unit[]; m: Measured[]; pageInEntry: number }
export interface OutPage { d: PageDesc; num: string; bodyNo: number; front: boolean; recto: boolean; phys: number }
export interface TocRow { label: string; page: string; level: 0 | 1 }

export interface Built { pages: OutPage[]; totalBody: number; sections: { section: Section; pages: number }[] }

export function buildDocument(o: {
  nb: Notebook; sections: Section[]; entries: Entry[]; entryNos: Map<string, number>
  measured: Map<string, Measured[]>; s: PrintSettings; scope: PrintScope; C: number
}): Built {
  const { s, C } = o
  // 1) body pages per section
  type Sec = { section: Section; sectionNo: number; pages: PageDesc[]; entryFirst: { entry: Entry; at: number }[] }
  const secs: Sec[] = []
  o.sections.forEach((section, si) => {
    const es = o.entries.filter(e => e.sectionId === section.id)
    if (!es.length) return
    const pages: PageDesc[] = []
    const entryFirst: Sec['entryFirst'] = []
    for (const e of es) {
      const units = unitsFor(e, s)
      const m = o.measured.get(e.id)
      if (!m) continue
      entryFirst.push({ entry: e, at: pages.length })
      paginateUnits(units, m, C).forEach((p, k) => pages.push({ kind: 'body', entry: e, section, entryNo: o.entryNos.get(e.id) || 0, idx: p.idx, fit: p.fit, units, m, pageInEntry: k }))
    }
    secs.push({ section, sectionNo: si + 1, pages, entryFirst })
  })

  // 2) assemble with front matter; TOC size depends on rows only
  const tocRows: number = secs.reduce((a, x) => a + 1 + x.entryFirst.length, 0)
  const rowsPerPage = Math.max(8, Math.floor((C - 60) / 22))
  const tocPages = s.toc && secs.length ? Math.ceil(tocRows / rowsPerPage) : 0

  const seq: { d: PageDesc; front: boolean }[] = []
  const pushBlankIfNeeded = () => { if (s.twoSided && s.blankForDuplex && seq.length % 2 === 1) seq.push({ d: { kind: 'blank' }, front: !anyBody }) }
  let anyBody = false
  if (s.cover) seq.push({ d: { kind: 'cover' }, front: true })
  if (tocPages) { pushBlankIfNeeded(); for (let i = 0; i < tocPages; i++) seq.push({ d: { kind: 'toc', rows: [], first: i === 0 }, front: true }) }
  const secStart = new Map<string, number>()
  const entryStart = new Map<string, number>()
  for (const x of secs) {
    pushBlankIfNeeded()
    if (s.dividers) seq.push({ d: { kind: 'divider', section: x.section, sectionNo: x.sectionNo, entryCount: x.entryFirst.length, pageCount: x.pages.length }, front: false })
    anyBody = true
    secStart.set(x.section.id, seq.length)
    x.pages.forEach((p, i) => {
      const ef = x.entryFirst.find(f => f.at === i)
      if (ef) entryStart.set(ef.entry.id, seq.length)
      seq.push({ d: p, front: false })
    })
  }

  // 3) numbering
  let bodyNo = s.startNumber - 1, frontNo = 0
  const out: OutPage[] = seq.map((x, i) => {
    const front = x.front
    let num = '', bn = 0
    if (front) { frontNo++; if (s.numbering === 'roman-arabic') num = roman(frontNo) }
    else { bodyNo++; bn = bodyNo; if (s.numbering !== 'none') num = String(bodyNo) }
    return { d: x.d, num, bodyNo: bn, front, recto: i % 2 === 0, phys: i + 1 }
  })
  const totalBody = out.filter(p => !p.front).length

  // 4) TOC rows
  if (tocPages) {
    const rows: TocRow[] = []
    for (const x of secs) {
      const si = secStart.get(x.section.id)!
      rows.push({ label: x.section.name, page: out[si]?.num || '', level: 0 })
      for (const ef of x.entryFirst) { const ei = entryStart.get(ef.entry.id)!; rows.push({ label: `Entry ${o.entryNos.get(ef.entry.id)} · ${ef.entry.title}`, page: out[ei]?.num || '', level: 1 }) }
    }
    let k = 0
    for (const p of out) if (p.d.kind === 'toc') { p.d.rows = rows.slice(k * rowsPerPage, (k + 1) * rowsPerPage); k++ }
  }

  // 5) page range filter (by body page number)
  const inRange = parseRange(o.scope.pageRange)
  const pages = inRange ? out.filter(p => p.front || p.d.kind === 'blank' || inRange(p.bodyNo)) : out
  return { pages, totalBody, sections: secs.map(x => ({ section: x.section, pages: x.pages.length + (s.dividers ? 1 : 0) })) }
}

export function fillTokens(tpl: string, ctx: Record<string, string>) {
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in ctx ? ctx[k] : m))
}
