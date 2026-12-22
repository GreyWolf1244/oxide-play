import type { PaperId, StageId } from '../db'

export const STAGES: { id: StageId; label: string; short: string; color: string; bg: string; paperBg: string; paperFg: string; hint: string }[] = [
  { id: 'identify', label: 'Identify the problem', short: 'Identify', color: '#F2A65A', bg: '#3a2a1a', paperBg: '#fbe8d2', paperFg: '#9a5a12', hint: 'Write down the problem, constraints and game rules before the next build.' },
  { id: 'brainstorm', label: 'Brainstorm', short: 'Brainstorm', color: '#B9AEFF', bg: '#2b2647', paperBg: '#e9e5ff', paperFg: '#5543b8', hint: 'Sketch at least three options so judges see you explored the design space.' },
  { id: 'select', label: 'Select the best solution', short: 'Select', color: '#6FE0C2', bg: '#173831', paperBg: '#dcf3ec', paperFg: '#1d7a62', hint: 'A decision matrix with weighted criteria shows how you picked a winner.' },
  { id: 'build', label: 'Build & program', short: 'Build', color: '#7DB2FF', bg: '#1c2c45', paperBg: '#dfeafc', paperFg: '#2d5ea8', hint: 'Log what you built and the code behind it, with photos.' },
  { id: 'test', label: 'Test & evaluate', short: 'Test', color: '#FF8FA6', bg: '#3d1f28', paperBg: '#fde2e8', paperFg: '#b5334f', hint: 'Run trials, record the numbers, and chart the results.' },
  { id: 'iterate', label: 'Repeat / iterate', short: 'Iterate', color: '#C8CCD3', bg: '#2b2f37', paperBg: '#e9e5dd', paperFg: '#55524a', hint: 'Close the loop: what did the last test change in the design?' },
]
export const stageOf = (id: string) => STAGES.find(s => s.id === id) || STAGES[0]

export const PAPERS: Record<PaperId, { label: string; w: number; h: number }> = {
  letter: { label: 'Letter 8.5×11', w: 8.5, h: 11 },
  a4: { label: 'A4 210×297', w: 8.27, h: 11.69 },
  legal: { label: 'Legal 8.5×14', w: 8.5, h: 14 },
  a5: { label: 'A5 148×210', w: 5.83, h: 8.27 },
}
export const DPI = 96
export function paperPx(paper: PaperId, orientation: 'portrait' | 'landscape') {
  const p = PAPERS[paper] || PAPERS.letter
  const w = Math.round(p.w * DPI), h = Math.round(p.h * DPI)
  return orientation === 'landscape' ? { w: h, h: w } : { w, h }
}

export const NOTEBOOK_COLORS = ['#F2A65A', '#A99BFF', '#6FE0C2', '#7DB2FF', '#FF8FA6', '#E9D27A', '#C8CCD3']

export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString('en-US', opts)
}
export const fmtLong = (iso: string) => fmtDate(iso, { month: 'short', day: 'numeric', year: 'numeric' })
export function todayISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function ago(ts: number) {
  const s = Math.max(0, (Date.now() - ts) / 1000)
  if (s < 45) return `${Math.max(1, Math.round(s))}s ago`
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  return `${Math.round(s / 86400)}d ago`
}
export function greeting(d = new Date()) {
  const h = d.getHours()
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Good night'
}
export function roman(n: number, upper = false) {
  if (n <= 0) return String(n)
  const map: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]
  let out = ''
  for (const [v, s] of map) while (n >= v) { out += s; n -= v }
  return upper ? out.toUpperCase() : out
}
export function initials(name: string) {
  return (name || '?').trim().split(/\s+/).map(s => s[0]).slice(0, 1).join('').toUpperCase()
}
