import type { PaperId, StageId } from '../db'

export interface HF { left: string; center: string; right: string }
export interface PrintSettings {
  cover: boolean; coverImage: string; coverTitle: string; coverSubtitle: string
  toc: boolean; dividers: boolean; blankForDuplex: boolean
  paper: PaperId; orientation: 'portrait' | 'landscape'
  margins: { top: number; bottom: number; inner: number; outer: number }; gutter: number
  scale: number; perSheet: 1 | 2 | 4; twoSided: boolean
  color: 'color' | 'gray'; imageQuality: 'high' | 'standard' | 'draft'; codeTheme: 'light' | 'dark' | 'mono'
  showComments: boolean; watermark: string
  header: HF; footer: HF; headerRule: boolean
  numbering: 'roman-arabic' | 'arabic' | 'none'; startNumber: number
}
export interface PrintScope {
  notebookId: string
  sectionsOff: string[]; entriesOff: string[]
  sectionOrder: string[]; entryOrder: Record<string, string[]>
  stage: StageId | ''; author: string; from: string; to: string; pageRange: string
}

export const DEFAULT_SETTINGS: PrintSettings = {
  cover: true, coverImage: 'builtin-2', coverTitle: '', coverSubtitle: '',
  toc: true, dividers: true, blankForDuplex: false,
  paper: 'letter', orientation: 'portrait',
  margins: { top: 0.75, bottom: 0.75, inner: 1.0, outer: 0.6 }, gutter: 0,
  scale: 100, perSheet: 1, twoSided: true,
  color: 'color', imageQuality: 'high', codeTheme: 'light', showComments: false, watermark: '',
  header: { left: '{team} · {section}', center: '', right: 'Entry {entry} · Page {page} of {total}' },
  footer: { left: '', center: '', right: '' }, headerRule: true,
  numbering: 'roman-arabic', startNumber: 1,
}

export const BUILTIN_PRESETS: { name: string; settings: Partial<PrintSettings> }[] = [
  { name: 'Judging copy', settings: { ...DEFAULT_SETTINGS } },
  { name: 'Team archive', settings: { ...DEFAULT_SETTINGS, twoSided: false, blankForDuplex: false, showComments: true, margins: { top: 0.75, bottom: 0.75, inner: 0.75, outer: 0.75 }, footer: { left: 'Printed {today}', center: '', right: '' } } },
  { name: 'Quick draft', settings: { ...DEFAULT_SETTINGS, cover: false, toc: false, dividers: false, blankForDuplex: false, twoSided: false, perSheet: 2, color: 'gray', imageQuality: 'draft', codeTheme: 'mono', watermark: 'DRAFT', numbering: 'arabic', margins: { top: 0.5, bottom: 0.5, inner: 0.5, outer: 0.5 } } },
]

export const TOKENS = ['{team}', '{notebook}', '{section}', '{entry}', '{title}', '{page}', '{total}', '{date}', '{author}', '{today}']

export function parseRange(s: string): ((n: number) => boolean) | null {
  const t = s.trim()
  if (!t) return null
  const parts = t.split(',').map(x => x.trim()).filter(Boolean).map(p => {
    const m = p.match(/^(\d+)\s*(?:-|–)\s*(\d+)?$/)
    if (m) return [Number(m[1]), m[2] ? Number(m[2]) : Infinity] as [number, number]
    const n = Number(p); return isNaN(n) ? null : ([n, n] as [number, number])
  }).filter(Boolean) as [number, number][]
  if (!parts.length) return null
  return n => parts.some(([a, b]) => n >= a && n <= b)
}
