/* Design block: vector scene model + geometry.
   A scene is plain JSON stored in the `design` block's `scene` attr (so it saves, syncs,
   backs up and prints with the entry). Coordinates are artboard pixels (1 px = 1/96 in on paper);
   `ppu` says how many pixels make one drawing unit (in / mm / cm) for dimension lines. */
import { uid } from '../db'

export type Units = 'in' | 'mm' | 'cm'
export type Kind = 'rect' | 'ellipse' | 'poly' | 'line' | 'path' | 'text' | 'dim' | 'image' | 'group'
export interface PNode { x: number; y: number; ix?: number; iy?: number; ox?: number; oy?: number; s?: 0 | 1 }
export interface Sub { pts: PNode[]; closed: boolean }
export interface Item {
  id: string; t: Kind; name?: string; hidden?: boolean; locked?: boolean
  fill?: string; stroke?: string; sw?: number; dash?: string; opacity?: number; a0?: boolean; a1?: boolean; fr?: 'evenodd'
  x?: number; y?: number; w?: number; h?: number; rot?: number; rx?: number
  sides?: number; star?: number
  x1?: number; y1?: number; x2?: number; y2?: number; off?: number; label?: string
  subs?: Sub[]
  text?: string; size?: number; weight?: number; align?: 'start' | 'middle' | 'end'
  assetId?: string; fx?: boolean; fy?: boolean
  items?: Item[]
}
export interface Scene { v: 1; w: number; h: number; units: Units; ppu: number; grid: number; showGrid: boolean; snap: boolean; psnap: boolean; bg: string; items: Item[] }
export interface Box { x: number; y: number; w: number; h: number }
export type Pt = { x: number; y: number }

export const PAGE_W = 672 // content width of a Letter page at 96 dpi
export const ARTBOARDS = [
  { id: 'page', label: 'Page width · 672 × 420', w: 672, h: 420 },
  { id: 'wide', label: 'Wide · 672 × 378 (16:9)', w: 672, h: 378 },
  { id: 'tall', label: 'Tall · 672 × 860', w: 672, h: 860 },
  { id: 'square', label: 'Square · 480 × 480', w: 480, h: 480 },
  { id: 'half', label: 'Half width · 336 × 252', w: 336, h: 252 },
]
export const PPU_DEFAULT: Record<Units, number> = { in: 24, mm: 1, cm: 10 }

export function emptyScene(): Scene {
  return { v: 1, w: 672, h: 420, units: 'in', ppu: 24, grid: 12, showGrid: true, snap: true, psnap: true, bg: '', items: [] }
}
export function normScene(s: any): Scene {
  const d = emptyScene()
  if (!s || typeof s !== 'object') return d
  return { ...d, ...s, items: Array.isArray(s.items) ? s.items : [] }
}

export const PALETTE = [
  { c: '#24262b', n: 'Ink' }, { c: '#55524a', n: 'Pencil' }, { c: '#8B9099', n: 'Graphite' }, { c: '#ffffff', n: 'White' },
  { c: '#F2A65A', n: 'Amber' }, { c: '#A99BFF', n: 'Lavender' }, { c: '#6FE0C2', n: 'Mint' }, { c: '#7DB2FF', n: 'Sky' }, { c: '#FF8FA6', n: 'Rose' }, { c: '#E9D27A', n: 'Sand' },
  { c: '#D7263D', n: 'VEX red' }, { c: '#1E5AA8', n: 'VEX blue' }, { c: '#2E9D4F', n: 'Field green' }, { c: '#F5C400', n: 'Yellow' }, { c: '#B8BEC6', n: 'Aluminum' }, { c: '#5b6470', n: 'Steel' },
]
export const DASHES: { id: string; label: string }[] = [{ id: '', label: 'Solid' }, { id: 'dash', label: 'Dashed' }, { id: 'dot', label: 'Dotted' }, { id: 'dashdot', label: 'Dash-dot' }]
export function dashArray(dash: string | undefined, sw: number) {
  const w = Math.max(1, sw)
  if (dash === 'dash') return `${w * 4} ${w * 3}`
  if (dash === 'dot') return `0.01 ${w * 2.2}`
  if (dash === 'dashdot') return `${w * 5} ${w * 2.2} 0.01 ${w * 2.2}`
  return undefined
}
export const KIND_LABEL: Record<Kind, string> = { rect: 'Rectangle', ellipse: 'Ellipse', poly: 'Polygon', line: 'Line', path: 'Path', text: 'Text', dim: 'Dimension', image: 'Image', group: 'Group' }
export const itemLabel = (it: Item) => it.name || (it.t === 'line' && it.a1 ? 'Arrow' : it.t === 'poly' && it.star ? 'Star' : it.t === 'text' ? (it.text || 'Text').split('\n')[0].slice(0, 24) : KIND_LABEL[it.t])

/* ---------------- tree helpers ---------------- */
export const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))
export function findItem(items: Item[], id: string): Item | null {
  for (const it of items) { if (it.id === id) return it; if (it.items) { const f = findItem(it.items, id); if (f) return f } }
  return null
}
export function topOf(items: Item[], id: string): Item | null {
  for (const it of items) { if (it.id === id || (it.items && findItem(it.items, id))) return it }
  return null
}
export function mapItems(items: Item[], id: string, fn: (it: Item) => Item | null): Item[] {
  const out: Item[] = []
  for (const it of items) {
    if (it.id === id) { const r = fn(it); if (r) out.push(r); continue }
    if (it.items) out.push({ ...it, items: mapItems(it.items, id, fn) }); else out.push(it)
  }
  return out
}
export function leaves(it: Item): Item[] { return it.t === 'group' ? (it.items || []).flatMap(leaves) : [it] }
export function reid(it: Item): Item { const c = clone(it); const walk = (x: Item) => { x.id = uid(); x.items?.forEach(walk) }; walk(c); return c }

/* ---------------- geometry ---------------- */
export const rad = (d: number) => (d * Math.PI) / 180
export function rotPt(x: number, y: number, cx: number, cy: number, deg: number): Pt {
  if (!deg) return { x, y }
  const a = rad(deg), c = Math.cos(a), s = Math.sin(a)
  return { x: cx + (x - cx) * c - (y - cy) * s, y: cy + (x - cx) * s + (y - cy) * c }
}
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
const K = 0.5522847498

/** Vertices of a polygon / star inscribed in its box (local, unrotated). */
export function polyPts(it: Item): Pt[] {
  const n = Math.max(3, Math.round(it.sides || 6)), cx = it.x! + it.w! / 2, cy = it.y! + it.h! / 2, rx = it.w! / 2, ry = it.h! / 2
  const pts: Pt[] = []
  const m = it.star ? n * 2 : n
  for (let i = 0; i < m; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / m
    const r = it.star && i % 2 ? it.star : 1
    pts.push({ x: cx + Math.cos(a) * rx * r, y: cy + Math.sin(a) * ry * r })
  }
  return pts
}

/** Any drawable shape as editable subpaths in artboard coordinates (rotation baked in). */
export function toSubs(it: Item): Sub[] {
  const x = it.x ?? 0, y = it.y ?? 0, w = it.w ?? 0, h = it.h ?? 0
  const cx = x + w / 2, cy = y + h / 2, rot = it.rot || 0
  const R = (p: PNode): PNode => {
    if (!rot) return p
    const a = rotPt(p.x, p.y, cx, cy, rot), o: PNode = { x: a.x, y: a.y, s: p.s }
    if (p.ix != null) { const q = rotPt(p.ix, p.iy!, cx, cy, rot); o.ix = q.x; o.iy = q.y }
    if (p.ox != null) { const q = rotPt(p.ox, p.oy!, cx, cy, rot); o.ox = q.x; o.oy = q.y }
    return o
  }
  if (it.t === 'path') return clone(it.subs || [])
  if (it.t === 'line' || it.t === 'dim') return [{ pts: [{ x: it.x1!, y: it.y1! }, { x: it.x2!, y: it.y2! }], closed: false }]
  if (it.t === 'rect' || it.t === 'image') {
    const r = Math.min(it.rx || 0, w / 2, h / 2)
    if (!r || it.t === 'image') return [{ pts: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }].map(R), closed: true }]
    const k = r * (1 - K)
    const pts: PNode[] = [
      { x: x + r, y, ix: x + k, iy: y }, { x: x + w - r, y, ox: x + w - k, oy: y },
      { x: x + w, y: y + r, ix: x + w, iy: y + k }, { x: x + w, y: y + h - r, ox: x + w, oy: y + h - k },
      { x: x + w - r, y: y + h, ix: x + w - k, iy: y + h }, { x: x + r, y: y + h, ox: x + k, oy: y + h },
      { x, y: y + h - r, ix: x, iy: y + h - k }, { x, y: y + r, ox: x, oy: y + k },
    ]
    return [{ pts: pts.map(R), closed: true }]
  }
  if (it.t === 'ellipse') {
    const rx = w / 2, ry = h / 2
    const pts: PNode[] = [
      { x: cx, y, ix: cx - rx * K, iy: y, ox: cx + rx * K, oy: y, s: 1 },
      { x: x + w, y: cy, ix: x + w, iy: cy - ry * K, ox: x + w, oy: cy + ry * K, s: 1 },
      { x: cx, y: y + h, ix: cx + rx * K, iy: y + h, ox: cx - rx * K, oy: y + h, s: 1 },
      { x, y: cy, ix: x, iy: cy + ry * K, ox: x, oy: cy - ry * K, s: 1 },
    ]
    return [{ pts: pts.map(R), closed: true }]
  }
  if (it.t === 'poly') return [{ pts: polyPts(it).map(p => R({ x: p.x, y: p.y })), closed: true }]
  return []
}

export function subD(s: Sub): string {
  const p = s.pts
  if (!p.length) return ''
  const f = (n: number) => Math.round(n * 100) / 100
  let d = `M${f(p[0].x)} ${f(p[0].y)}`
  const seg = (a: PNode, b: PNode) => {
    if (a.ox != null || b.ix != null) d += ` C${f(a.ox ?? a.x)} ${f(a.oy ?? a.y)} ${f(b.ix ?? b.x)} ${f(b.iy ?? b.y)} ${f(b.x)} ${f(b.y)}`
    else d += ` L${f(b.x)} ${f(b.y)}`
  }
  for (let i = 1; i < p.length; i++) seg(p[i - 1], p[i])
  if (s.closed && p.length > 1) { seg(p[p.length - 1], p[0]); d += ' Z' }
  return d
}
export const subsD = (subs: Sub[]) => subs.map(subD).join(' ')

/** Path data in the item's local frame (rect / ellipse / poly draw unrotated and get a rotate() transform). */
export function localD(it: Item): string {
  if (it.t === 'path') return subsD(it.subs || [])
  if (it.t === 'line' || it.t === 'dim') return `M${it.x1} ${it.y1} L${it.x2} ${it.y2}`
  return subsD(toSubs({ ...it, rot: 0 }))
}

/** Cubic bezier point. */
function bz(a: number, b: number, c: number, d: number, t: number) { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d }
export function segPts(a: PNode, b: PNode, steps = 16): Pt[] {
  if (a.ox == null && b.ix == null) return [{ x: a.x, y: a.y }, { x: b.x, y: b.y }]
  const c1 = { x: a.ox ?? a.x, y: a.oy ?? a.y }, c2 = { x: b.ix ?? b.x, y: b.iy ?? b.y }
  const out: Pt[] = []
  for (let i = 0; i <= steps; i++) { const t = i / steps; out.push({ x: bz(a.x, c1.x, c2.x, b.x, t), y: bz(a.y, c1.y, c2.y, b.y, t) }) }
  return out
}
export function flattenSub(s: Sub, steps = 16): Pt[] {
  const p = s.pts, out: Pt[] = []
  if (!p.length) return out
  out.push({ x: p[0].x, y: p[0].y })
  const n = s.closed ? p.length : p.length - 1
  for (let i = 0; i < n; i++) out.push(...segPts(p[i], p[(i + 1) % p.length], steps).slice(1))
  return out
}

let measureCtx: CanvasRenderingContext2D | null = null
export function textSize(it: Item): { w: number; h: number; lines: string[] } {
  const lines = (it.text || '').split('\n'), size = it.size || 16
  let w = 0
  try {
    if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d')
    measureCtx!.font = `${it.weight || 500} ${size}px Inter, sans-serif`
    for (const l of lines) w = Math.max(w, measureCtx!.measureText(l || ' ').width)
  } catch { w = Math.max(...lines.map(l => l.length)) * size * 0.56 }
  return { w, h: lines.length * size * 1.25, lines }
}
/** Local box of a text item: x,y is the first baseline at the anchor. */
export function textBox(it: Item): Box {
  const { w, h } = textSize(it), size = it.size || 16
  const x = it.align === 'middle' ? it.x! - w / 2 : it.align === 'end' ? it.x! - w : it.x!
  return { x, y: it.y! - size * 0.95, w, h }
}

function boxOf(pts: Pt[]): Box {
  if (!pts.length) return { x: 0, y: 0, w: 0, h: 0 }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of pts) { if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y; if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}
export function outlinePts(it: Item): Pt[] {
  if (it.t === 'group') return (it.items || []).flatMap(outlinePts)
  if (it.t === 'text') {
    const b = textBox(it), r = it.rot || 0
    return [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(([x, y]) => rotPt(x, y, it.x!, it.y!, r))
  }
  if (it.t === 'dim') { const g = dimGeom(it); return [{ x: it.x1!, y: it.y1! }, { x: it.x2!, y: it.y2! }, g.a, g.b, g.mid] }
  return toSubs(it).flatMap(s => flattenSub(s, 12))
}
export const bbox = (it: Item): Box => boxOf(outlinePts(it))
export function unionBox(items: Item[]): Box | null {
  const pts = items.filter(i => !i.hidden).flatMap(outlinePts)
  return pts.length ? boxOf(pts) : null
}

/* Dimension line geometry: the measured segment, offset perpendicular by `off`. */
export function dimGeom(it: Item) {
  const p1 = { x: it.x1!, y: it.y1! }, p2 = { x: it.x2!, y: it.y2! }
  const len = dist(p1, p2) || 1
  const nx = -(p2.y - p1.y) / len, ny = (p2.x - p1.x) / len
  const off = it.off ?? -18
  const a = { x: p1.x + nx * off, y: p1.y + ny * off }, b = { x: p2.x + nx * off, y: p2.y + ny * off }
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  let ang = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI
  if (ang > 90) ang -= 180; if (ang <= -90) ang += 180
  const ext = Math.sign(off || 1) * 5
  return { p1, p2, a, b, mid, ang, len, nx, ny, ext }
}
export function fmtLen(px: number, s: Pick<Scene, 'ppu' | 'units'>) {
  const v = px / (s.ppu || 1)
  const r = s.units === 'mm' ? (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) : Math.round(v * 100) / 100
  return `${r} ${s.units}`
}
export const dimLabel = (it: Item, s: Pick<Scene, 'ppu' | 'units'>) => (it.label && it.label.trim() ? it.label : fmtLen(dist({ x: it.x1!, y: it.y1! }, { x: it.x2!, y: it.y2! }), s))

/* ---------------- transforms (always applied to a copy) ---------------- */
function mapNodes(subs: Sub[], f: (x: number, y: number) => Pt): Sub[] {
  return subs.map(s => ({
    closed: s.closed,
    pts: s.pts.map(p => {
      const a = f(p.x, p.y), o: PNode = { x: a.x, y: a.y }
      if (p.s) o.s = p.s
      if (p.ix != null) { const q = f(p.ix, p.iy!); o.ix = q.x; o.iy = q.y }
      if (p.ox != null) { const q = f(p.ox, p.oy!); o.ox = q.x; o.oy = q.y }
      return o
    }),
  }))
}
export function translate(it: Item, dx: number, dy: number): Item {
  const o = { ...it }
  if (o.t === 'group') o.items = o.items!.map(c => translate(c, dx, dy))
  else if (o.t === 'path') o.subs = mapNodes(o.subs!, (x, y) => ({ x: x + dx, y: y + dy }))
  else if (o.t === 'line' || o.t === 'dim') { o.x1! += dx; o.x2! += dx; o.y1! += dy; o.y2! += dy }
  else { o.x! += dx; o.y! += dy }
  return o
}
export function scaleItem(it: Item, sx: number, sy: number, ox: number, oy: number): Item {
  const o = { ...it }
  const S = (x: number, y: number) => ({ x: ox + (x - ox) * sx, y: oy + (y - oy) * sy })
  if (o.t === 'group') o.items = o.items!.map(c => scaleItem(c, sx, sy, ox, oy))
  else if (o.t === 'path') o.subs = mapNodes(o.subs!, S)
  else if (o.t === 'line' || o.t === 'dim') { const a = S(o.x1!, o.y1!), b = S(o.x2!, o.y2!); o.x1 = a.x; o.y1 = a.y; o.x2 = b.x; o.y2 = b.y; if (o.t === 'dim' && sx * sy < 0) o.off = -(o.off ?? -18) }
  else if (o.t === 'text') {
    const a = S(o.x!, o.y!); o.x = a.x; o.y = a.y
    o.size = Math.max(4, Math.round((o.size || 16) * Math.sqrt(Math.abs(sx * sy)) * 10) / 10)
    if (sx * sy < 0) o.rot = -(o.rot || 0)
  } else {
    const c = S(o.x! + o.w! / 2, o.y! + o.h! / 2)
    const r = rad(o.rot || 0), cs = Math.abs(Math.cos(r)), sn = Math.abs(Math.sin(r))
    // rotated boxes: scale along their own axes by the nearer screen axis
    const kx = cs >= sn ? Math.abs(sx) : Math.abs(sy), ky = cs >= sn ? Math.abs(sy) : Math.abs(sx)
    o.w = Math.max(0.5, o.w! * kx); o.h = Math.max(0.5, o.h! * ky)
    o.x = c.x - o.w / 2; o.y = c.y - o.h / 2
    if (o.rx) o.rx = o.rx * Math.min(kx, ky)
    if (sx * sy < 0) o.rot = -(o.rot || 0)
    if (o.t === 'image') { if (sx < 0) o.fx = !o.fx; if (sy < 0) o.fy = !o.fy }
  }
  return o
}
export function rotateItem(it: Item, deg: number, cx: number, cy: number): Item {
  const o = { ...it }
  const R = (x: number, y: number) => rotPt(x, y, cx, cy, deg)
  const norm = (a: number) => { let r = ((a % 360) + 540) % 360 - 180; if (Math.abs(r) < 1e-9) r = 0; return Math.round(r * 100) / 100 }
  if (o.t === 'group') o.items = o.items!.map(c => rotateItem(c, deg, cx, cy))
  else if (o.t === 'path') o.subs = mapNodes(o.subs!, R)
  else if (o.t === 'line' || o.t === 'dim') { const a = R(o.x1!, o.y1!), b = R(o.x2!, o.y2!); o.x1 = a.x; o.y1 = a.y; o.x2 = b.x; o.y2 = b.y }
  else if (o.t === 'text') { const a = R(o.x!, o.y!); o.x = a.x; o.y = a.y; o.rot = norm((o.rot || 0) + deg) }
  else { const c = R(o.x! + o.w! / 2, o.y! + o.h! / 2); o.x = c.x - o.w! / 2; o.y = c.y - o.h! / 2; o.rot = norm((o.rot || 0) + deg) }
  return o
}
/** Shape → editable path, keeping style. Groups convert each child. */
export function toPath(it: Item): Item {
  if (it.t === 'group') return { ...it, items: it.items!.map(toPath) }
  if (it.t === 'path' || it.t === 'text' || it.t === 'image' || it.t === 'dim') return it
  const subs = toSubs(it)
  const o: Item = { id: it.id, t: 'path', name: it.name, hidden: it.hidden, locked: it.locked, fill: it.fill, stroke: it.stroke, sw: it.sw, dash: it.dash, opacity: it.opacity, subs }
  if (it.t === 'line') { o.a0 = it.a0; o.a1 = it.a1; o.fill = 'none' }
  return o
}

/* ---------------- point editing ---------------- */
/** Split segment i → i+1 of a subpath at t (de Casteljau); returns the index of the new node. */
export function splitAt(s: Sub, i: number, t: number): number {
  const a = s.pts[i], j = (i + 1) % s.pts.length, b = s.pts[j]
  if (a.ox == null && b.ix == null) {
    s.pts.splice(i + 1, 0, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
    return i + 1
  }
  const P0 = { x: a.x, y: a.y }, P1 = { x: a.ox ?? a.x, y: a.oy ?? a.y }, P2 = { x: b.ix ?? b.x, y: b.iy ?? b.y }, P3 = { x: b.x, y: b.y }
  const L = (p: Pt, q: Pt) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t })
  const A = L(P0, P1), B = L(P1, P2), C = L(P2, P3), D = L(A, B), E = L(B, C), F = L(D, E)
  a.ox = A.x; a.oy = A.y; b.ix = C.x; b.iy = C.y
  s.pts.splice(i + 1, 0, { x: F.x, y: F.y, ix: D.x, iy: D.y, ox: E.x, oy: E.y, s: 1 })
  return i + 1
}
/** Nearest point on any segment of the subpaths. */
export function nearestSeg(subs: Sub[], p: Pt): { si: number; i: number; t: number; d: number } | null {
  let best: { si: number; i: number; t: number; d: number } | null = null
  subs.forEach((s, si) => {
    const n = s.closed ? s.pts.length : s.pts.length - 1
    for (let i = 0; i < n; i++) {
      const pts = segPts(s.pts[i], s.pts[(i + 1) % s.pts.length], 40)
      const curved = pts.length > 2
      for (let k = 0; k < pts.length - 1; k++) {
        const A = pts[k], B = pts[k + 1], vx = B.x - A.x, vy = B.y - A.y, L2 = vx * vx + vy * vy || 1
        const u = Math.max(0, Math.min(1, ((p.x - A.x) * vx + (p.y - A.y) * vy) / L2))
        const d = Math.hypot(A.x + vx * u - p.x, A.y + vy * u - p.y)
        const t = curved ? (k + u) / (pts.length - 1) : u
        if (!best || d < best.d) best = { si, i, t, d }
      }
    }
  })
  return best
}
/** Make a node smooth: handles along the neighbours' direction (Catmull-Rom style). */
export function smoothNode(s: Sub, i: number) {
  const n = s.pts.length, p = s.pts[i]
  const prev = s.pts[i - 1] || (s.closed ? s.pts[n - 1] : null), next = s.pts[i + 1] || (s.closed ? s.pts[0] : null)
  const a = prev || p, b = next || p
  let dx = b.x - a.x, dy = b.y - a.y
  const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L
  const li = prev ? dist(p, prev) / 3 : 0, lo = next ? dist(p, next) / 3 : 0
  if (prev) { p.ix = p.x - dx * li; p.iy = p.y - dy * li } else { delete p.ix; delete p.iy }
  if (next) { p.ox = p.x + dx * lo; p.oy = p.y + dy * lo } else { delete p.ox; delete p.oy }
  p.s = 1
}
export function cornerNode(p: PNode) { delete p.ix; delete p.iy; delete p.ox; delete p.oy; delete p.s }

/* ---------------- freehand ---------------- */
function rdp(pts: Pt[], eps: number): Pt[] {
  if (pts.length < 3) return pts
  const a = pts[0], b = pts[pts.length - 1]
  let idx = 0, md = 0
  const vx = b.x - a.x, vy = b.y - a.y, L = Math.hypot(vx, vy) || 1
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((pts[i].x - a.x) * vy - (pts[i].y - a.y) * vx) / L
    if (d > md) { md = d; idx = i }
  }
  if (md <= eps) return [a, b]
  return [...rdp(pts.slice(0, idx + 1), eps).slice(0, -1), ...rdp(pts.slice(idx), eps)]
}
/** Freehand points → smooth bezier subpath. */
export function fitFreehand(raw: Pt[], eps: number): Sub {
  let pts = raw.filter((p, i) => i === 0 || dist(p, raw[i - 1]) > 0.5)
  if (pts.length < 2) pts = [raw[0], { x: raw[0].x + 0.1, y: raw[0].y }]
  const closed = pts.length > 8 && dist(pts[0], pts[pts.length - 1]) < Math.max(10, eps * 4)
  let simp = rdp(pts, eps)
  if (closed && simp.length > 3) simp = simp.slice(0, -1)
  const s: Sub = { pts: simp.map(p => ({ x: p.x, y: p.y })), closed: closed && simp.length > 2 }
  if (s.pts.length > 2) for (let i = 0; i < s.pts.length; i++) smoothNode(s, i)
  return s
}

/* ---------------- defaults for new shapes ---------------- */
export interface DrawStyle { fill: string; stroke: string; sw: number; dash: string; opacity: number }
export const DEFAULT_STYLE: DrawStyle = { fill: 'none', stroke: '#24262b', sw: 2, dash: '', opacity: 1 }
export function newItem(t: Kind, st: DrawStyle, extra: Partial<Item>): Item {
  const base: Item = { id: uid(), t, fill: st.fill, stroke: st.stroke, sw: st.sw, dash: st.dash, opacity: st.opacity }
  if (t === 'line' || t === 'path') base.fill = t === 'line' ? 'none' : st.fill
  if (t === 'dim') { base.stroke = '#1E5AA8'; base.sw = 1; base.fill = '#1E5AA8'; base.dash = ''; base.off = -18; base.size = 11 }
  if (t === 'text') { base.fill = st.stroke === 'none' ? '#24262b' : st.stroke; base.stroke = 'none'; base.size = 16; base.weight = 600; base.sw = 0 }
  if (t === 'image') { base.fill = 'none'; base.stroke = 'none'; base.sw = 0; base.opacity = 0.6 }
  return { ...base, ...extra }
}

/** Every anchor / corner / centre a drag can snap to (excluding some items). */
export function snapTargets(items: Item[], exclude: Set<string>): Pt[] {
  const out: Pt[] = []
  const walk = (it: Item) => {
    if (exclude.has(it.id) || it.hidden) return
    if (it.t === 'group') { it.items!.forEach(walk); return }
    if (it.t === 'path') it.subs!.forEach(s => s.pts.forEach(p => out.push({ x: p.x, y: p.y })))
    else if (it.t === 'line' || it.t === 'dim') out.push({ x: it.x1!, y: it.y1! }, { x: it.x2!, y: it.y2! })
    else if (it.t === 'poly') toSubs(it)[0].pts.forEach(p => out.push({ x: p.x, y: p.y }))
    else if (it.t === 'rect' || it.t === 'image') toSubs({ ...it, rx: 0 })[0].pts.forEach(p => out.push({ x: p.x, y: p.y }))
    if (it.t !== 'path' && it.t !== 'line' && it.t !== 'dim') { const b = bbox(it); out.push({ x: b.x + b.w / 2, y: b.y + b.h / 2 }) }
    if (it.t === 'ellipse') toSubs(it)[0].pts.forEach(p => out.push({ x: p.x, y: p.y }))
  }
  items.forEach(walk)
  return out
}

/* ---------------- document queries ---------------- */
export interface DesignRef { did: string; scene: Scene; caption: string; index: number }
/** Design blocks of an entry doc, in order (including those inside columns). */
export function designsOf(doc: any): DesignRef[] {
  const out: DesignRef[] = []
  let i = 0
  const walk = (n: any) => {
    if (!n || typeof n !== 'object') return
    if (n.type === 'design') out.push({ did: n.attrs?.did || '', scene: normScene(n.attrs?.scene), caption: n.attrs?.caption || '', index: i++ })
    if (Array.isArray(n.content)) n.content.forEach(walk)
  }
  walk(doc)
  return out
}
export function designNode(scene: Scene, caption = '', width = 100) {
  return { type: 'design', attrs: { did: uid(), scene, caption, width } }
}
export function sceneText(s: Scene): string[] {
  const out: string[] = []
  const walk = (it: Item) => { if (it.t === 'text' && it.text) out.push(it.text); if (it.t === 'dim' && it.label) out.push(it.label); if (it.name) out.push(it.name); it.items?.forEach(walk) }
  normScene(s).items.forEach(walk)
  return out
}

/** Sample for new notebooks: Ridge's drivetrain, top-down, to scale (16 px = 1 in). */
export function sampleDrivetrainScene(): Scene {
  const s: Scene = { ...emptyScene(), w: 672, h: 460, ppu: 16, grid: 8 }
  const st = (o: Partial<Item>): Item => ({ id: uid(), t: 'rect', fill: 'none', stroke: 'none', sw: 0, dash: '', opacity: 1, rot: 0, ...o } as Item)
  const wheels: Item[] = []
  for (const x of [176, 480]) for (const cy of [118, 230, 342]) wheels.push(st({ name: 'Wheel', x, y: cy - 26, w: 16, h: 52, rx: 3, fill: '#24262b' }))
  const motors: Item[] = []
  for (const x of [198, 450]) for (const cy of [118, 230, 342]) motors.push(st({ name: 'Motor', x, y: cy - 13, w: 24, h: 26, rx: 3, fill: '#D7263D', opacity: 0.85 }))
  const dim = (o: Partial<Item>): Item => ({ id: uid(), t: 'dim', stroke: '#1E5AA8', fill: '#1E5AA8', sw: 1, opacity: 1, size: 11, ...o } as Item)
  const text = (o: Partial<Item>): Item => ({ id: uid(), t: 'text', fill: '#24262b', stroke: 'none', sw: 0, opacity: 1, rot: 0, size: 12, weight: 600, ...o } as Item)
  s.items = [
    st({ name: 'Chassis', x: 192, y: 86, w: 288, h: 288, rx: 6, fill: '#dde1e6', stroke: '#5b6470', sw: 2 }),
    { id: uid(), t: 'group', name: 'Wheels (3.25 in omni)', items: wheels },
    { id: uid(), t: 'group', name: 'Drive motors', items: motors },
    st({ name: 'Intake rollers', x: 222, y: 58, w: 228, h: 22, rx: 11, fill: '#F2A65A', stroke: '#c86a12', sw: 1.5 }),
    st({ name: 'Brain', x: 286, y: 184, w: 100, h: 56, rx: 4, fill: '#ffffff', stroke: '#55524a', sw: 1.5 }),
    text({ text: 'V5 Brain', x: 336, y: 216, align: 'middle', size: 11, fill: '#55524a' }),
    { id: uid(), t: 'ellipse', name: 'Center of mass', x: 330, y: 274, w: 12, h: 12, rot: 0, fill: '#A99BFF', stroke: '#5543b8', sw: 1.5, opacity: 1 },
    text({ text: 'CG (est.)', x: 348, y: 284, size: 10.5, weight: 600, fill: '#5543b8' }),
    text({ name: 'Front label', text: 'FRONT · intake', x: 336, y: 44, align: 'middle', size: 11, weight: 700, fill: '#c86a12' }),
    dim({ name: 'Width', x1: 192, y1: 374, x2: 480, y2: 374, off: 30 }),
    dim({ name: 'Length', x1: 192, y1: 86, x2: 192, y2: 374, off: 42 }),
    dim({ name: 'Wheelbase', x1: 488, y1: 118, x2: 488, y2: 342, off: -40 }),
    text({ name: 'Title', text: 'Ridge · top view', x: 18, y: 30, size: 14, weight: 700 }),
    text({ name: 'Note', text: '6-motor tank · 3.25 in omnis · 1 grid square = 0.5 in', x: 654, y: 444, align: 'end', size: 10.5, weight: 500, fill: '#55524a' }),
  ]
  return s
}
