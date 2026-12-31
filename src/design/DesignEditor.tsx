/* Full-screen vector Design editor (desktop + touch).
   Tools: select, direct select (points), pen, pencil, rectangle, ellipse, polygon/star, line, arrow,
   text, dimension, image (trace), hand. Edits a Scene; every committed change is saved back
   into the design block's attrs by the host (EditorScreen). */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { uid } from '../db'
import { saveImage } from '../lib/assets'
import { isNative, pickImage, saveTextFile } from '../lib/native'
import { useBack } from '../lib/back'
import { Sheet, toast, useIsPhone } from '../components/ui'
import {
  ARTBOARDS, DASHES, DEFAULT_STYLE, PALETTE, PPU_DEFAULT, bbox, clone, cornerNode, dimGeom, dimLabel, dist, findItem, fitFreehand, fmtLen, itemLabel,
  leaves, localD, mapItems, nearestSeg, newItem, normScene, reid, rotateItem, scaleItem, smoothNode, snapTargets, splitAt, subsD, textBox, textSize,
  toPath, topOf, translate, unionBox, type Box, type DrawStyle, type Item, type PNode, type Pt, type Scene, type Units,
} from './model'
import { ItemEl, Markers } from './render'
import { booleanOp, type BoolOp } from './bool'
import { sceneToPNG, sceneToSVG, download, fileName } from './export'

type Tool = 'select' | 'direct' | 'pen' | 'pencil' | 'rect' | 'ellipse' | 'poly' | 'line' | 'arrow' | 'text' | 'dim' | 'image' | 'hand'
const I = (d: ReactNode) => <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
const TOOLS: { id: Tool; label: string; key: string; icon: ReactNode }[] = [
  { id: 'select', label: 'Select & move', key: 'V', icon: I(<path d="M5 3l10 7-4.5 1.2L13 17l-2 1-2.6-5.6L5 15z" fill="currentColor" stroke="none" />) },
  { id: 'direct', label: 'Direct select: edit points', key: 'A', icon: I(<><path d="M5 3l10 7-4.5 1.2L13 17l-2 1-2.6-5.6L5 15z" /></>) },
  { id: 'pen', label: 'Pen: click for corners, drag for curves', key: 'P', icon: I(<><path d="M10 2l4 8-4 8-4-8z" /><circle cx="10" cy="10" r="1.4" fill="currentColor" /></>) },
  { id: 'pencil', label: 'Pencil: freehand, smoothed', key: 'N', icon: I(<path d="M3 15c3-1 3-7 6-7s2 6 5 5 2-6 3-7" />) },
  { id: 'rect', label: 'Rectangle', key: 'R', icon: I(<rect x="3" y="5" width="14" height="10" rx="1.5" />) },
  { id: 'ellipse', label: 'Ellipse', key: 'E', icon: I(<ellipse cx="10" cy="10" rx="7" ry="5.5" />) },
  { id: 'poly', label: 'Polygon / star', key: 'Y', icon: I(<path d="M10 3l6.5 4.7-2.5 7.6H6L3.5 7.7z" />) },
  { id: 'line', label: 'Line', key: 'L', icon: I(<path d="M4 16L16 4" />) },
  { id: 'arrow', label: 'Arrow', key: 'W', icon: I(<><path d="M4 16L15 5" /><path d="M9 4.5h6.5V11" /></>) },
  { id: 'text', label: 'Text', key: 'T', icon: I(<path d="M4 5V3.5h12V5M10 3.5V17M7.5 17h5" />) },
  { id: 'dim', label: 'Dimension: measure to scale', key: 'D', icon: I(<><path d="M3 6v8M17 6v8M3 10h14" /><path d="M5.5 8L3 10l2.5 2M14.5 8l2.5 2-2.5 2" /></>) },
  { id: 'image', label: 'Image to trace over', key: 'I', icon: I(<><rect x="3" y="4" width="14" height="12" rx="1.5" /><path d="M3 13l4-4 4 4 2-2 4 4" /><circle cx="13" cy="7.5" r="1.2" /></>) },
  { id: 'hand', label: 'Hand: pan (or hold Space)', key: 'H', icon: I(<path d="M7 10V4.5a1.2 1.2 0 012.4 0V9m0-5.5a1.2 1.2 0 012.4 0V9m0-4a1.2 1.2 0 012.4 0v6c0 4-2.4 6-5.4 6-2.3 0-3.6-1.3-5-4l-1.2-2.4a1.2 1.2 0 012-1.2L7 11" />) },
]
const KEYMAP: Record<string, Tool> = Object.fromEntries(TOOLS.map(t => [t.key.toLowerCase(), t.id]))
const ROT_TYPES = new Set(['rect', 'ellipse', 'poly', 'text', 'image'])
const CLIP_KEY = 'gx-design-clip'
const STYLE_KEY = 'gx-design-style'
const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

interface View { z: number; x: number; y: number }
type Drag = any

export interface DesignEditorProps {
  initial: any
  readOnly: boolean
  title: string
  caption: string
  onSave: (s: Scene) => void
  onCaption?: (c: string) => void
  onClose: () => void
  onCopy?: (s: Scene, caption: string) => void
}

export default function DesignEditor(props: DesignEditorProps) {
  return createPortal(<Editor {...props} />, document.body)
}

function Editor({ initial, readOnly, title, caption: caption0, onSave, onCaption, onClose, onCopy }: DesignEditorProps) {
  const phone = useIsPhone()
  const [scene, setSceneS] = useState<Scene>(() => normScene(clone(initial)))
  const sceneRef = useRef(scene)
  const setScene = (s: Scene) => { sceneRef.current = s; setSceneS(s) }
  const past = useRef<Scene[]>([]), future = useRef<Scene[]>([])
  const lastKey = useRef<{ k: string; at: number }>({ k: '', at: 0 })
  const saveT = useRef(0), dirty = useRef(false)
  const [, bump] = useState(0)
  const [caption, setCaption] = useState(caption0)

  const [tool, setToolS] = useState<Tool>(readOnly ? 'hand' : 'select')
  const [sel, setSelS] = useState<string[]>([])
  const selRef = useRef(sel)
  const setSel = (s: string[]) => { selRef.current = s; setSelS(s) }
  const [dsel, setDselS] = useState<{ id: string; pts: string[] } | null>(null)
  const dselRef = useRef(dsel)
  const setDsel = (d: { id: string; pts: string[] } | null) => { dselRef.current = d; setDselS(d) }
  const [penId, setPenIdS] = useState<string | null>(null)
  const penRef = useRef<string | null>(null)
  const setPenId = (v: string | null) => { penRef.current = v; setPenIdS(v) }
  const [hover, setHover] = useState<Pt | null>(null)
  const [marquee, setMarquee] = useState<Box | null>(null)
  const [pencil, setPencil] = useState<Pt[] | null>(null)
  const [editText, setEditText] = useState<{ id: string; orig: Scene; isNew: boolean } | null>(null)
  const [rotInfo, setRotInfo] = useState<string>('')
  const [drawStyle, setDrawStyle] = useState<DrawStyle>(() => { try { return { ...DEFAULT_STYLE, ...JSON.parse(localStorage.getItem(STYLE_KEY) || '{}') } } catch { return DEFAULT_STYLE } })
  const [panel, setPanel] = useState<'' | 'inspect' | 'layers' | 'menu'>('')
  const [exportOpen, setExportOpen] = useState(false)

  const wrapRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setViewS] = useState<View>({ z: 1, x: 0, y: 0 })
  const viewRef = useRef(view)
  const setView = (v: View) => { viewRef.current = v; setViewS(v) }
  const userView = (v: View) => { touched.current = true; setView(v) }
  const touched = useRef(false) // the user zoomed / panned: stop auto-fitting on resize
  const space = useRef(false)

  /* ---------- history + saving ---------- */
  const persist = useCallback((s: Scene) => {
    if (readOnly) return
    dirty.current = true
    clearTimeout(saveT.current)
    saveT.current = window.setTimeout(() => { dirty.current = false; onSave(s) }, 300)
  }, [readOnly, onSave])
  const commit = (next: Scene, before: Scene = sceneRef.current, key = '') => {
    if (readOnly) return
    const now = Date.now()
    if (!(key && lastKey.current.k === key && now - lastKey.current.at < 900)) { past.current.push(before); if (past.current.length > 150) past.current.shift() }
    lastKey.current = { k: key, at: now }
    future.current = []
    setScene(next); persist(next); bump(x => x + 1)
  }
  const setItems = (items: Item[], before?: Scene, key?: string) => commit({ ...sceneRef.current, items }, before, key)
  const prune = (s: Scene) => {
    setSel(selRef.current.filter(id => s.items.some(i => i.id === id)))
    if (dselRef.current && !findItem(s.items, dselRef.current.id)) setDsel(null)
    if (penRef.current && !findItem(s.items, penRef.current)) setPenId(null)
  }
  const undo = () => { const p = past.current.pop(); if (!p) return; future.current.push(sceneRef.current); setScene(p); persist(p); prune(p); bump(x => x + 1) }
  const redo = () => { const f = future.current.pop(); if (!f) return; past.current.push(sceneRef.current); setScene(f); persist(f); prune(f); bump(x => x + 1) }
  const close = () => {
    if (penRef.current) finishPen()
    clearTimeout(saveT.current)
    if (dirty.current && !readOnly) onSave(sceneRef.current)
    onClose()
  }
  useBack(true, close)

  /* ---------- view ---------- */
  useLayoutEffect(() => {
    const el = wrapRef.current; if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [phone])
  const fit = (box?: Box) => {
    const s = sceneRef.current, b = box || { x: 0, y: 0, w: s.w, h: s.h }
    const pad = phone ? 16 : 48
    const z = Math.max(0.05, Math.min(8, Math.min((size.w - pad * 2) / Math.max(1, b.w), (size.h - pad * 2) / Math.max(1, b.h))))
    setView({ z, x: (size.w - b.w * z) / 2 - b.x * z, y: (size.h - b.h * z) / 2 - b.y * z })
  }
  useEffect(() => { if (size.w > 50 && size.h > 50 && !touched.current) fit() }, [size.w, size.h])
  const zoomAt = (f: number, sx = size.w / 2, sy = size.h / 2) => {
    const v = viewRef.current, z = Math.max(0.05, Math.min(16, v.z * f))
    userView({ z, x: sx - ((sx - v.x) / v.z) * z, y: sy - ((sy - v.y) / v.z) * z })
  }
  useEffect(() => {
    const el = svgRef.current; if (!el) return
    const f = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.0022 * (e.deltaMode ? 30 : 1)), e.clientX - r.left, e.clientY - r.top)
      else { const v = viewRef.current; const k = e.deltaMode ? 30 : 1; userView({ ...v, x: v.x - (e.shiftKey ? e.deltaY : e.deltaX) * k, y: v.y - (e.shiftKey ? 0 : e.deltaY) * k }) }
    }
    el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f)
  }, [size.w])

  const toWorld = (cx: number, cy: number): Pt => {
    const r = svgRef.current!.getBoundingClientRect(), v = viewRef.current
    return { x: (cx - r.left - v.x) / v.z, y: (cy - r.top - v.y) / v.z }
  }
  const toScreen = (p: Pt) => ({ x: p.x * view.z + view.x, y: p.y * view.z + view.y })

  /* ---------- selection helpers ---------- */
  const selItems = scene.items.filter(it => sel.includes(it.id))
  const selBox = selItems.length ? unionBox(selItems) : null
  const dItem = dsel ? findItem(scene.items, dsel.id) : null

  const setTool = (t: Tool) => {
    if (readOnly && t !== 'hand' && t !== 'select') return
    if (penRef.current && t !== 'pen') finishPen()
    if (t === 'image') { placeImage(); return }
    if (t === 'direct' && selRef.current.length === 1) {
      const top = findItem(sceneRef.current.items, selRef.current[0])
      if (top && top.t !== 'group') setDsel({ id: top.id, pts: [] })
    }
    if (t !== 'direct') setDsel(null)
    setToolS(t)
  }

  /* ---------- snapping ---------- */
  const snapper = (exclude: Set<string>) => {
    const s = sceneRef.current
    const targets = s.psnap ? snapTargets(s.items, exclude) : []
    return (p: Pt, alt = false): Pt => {
      if (alt) return p
      const tol = (coarse ? 14 : 8) / viewRef.current.z
      if (s.psnap) {
        let best: Pt | null = null, bd = tol
        for (const t of targets) { const d = dist(t, p); if (d < bd) { bd = d; best = t } }
        if (best) return { ...best }
      }
      if (s.snap && s.grid > 0) return { x: Math.round(p.x / s.grid) * s.grid, y: Math.round(p.y / s.grid) * s.grid }
      return p
    }
  }

  /* ---------- actions ---------- */
  const mapSel = (fn: (it: Item) => Item, key?: string) => setItems(sceneRef.current.items.map(it => (selRef.current.includes(it.id) ? fn(it) : it)), undefined, key)
  const del = () => {
    const d = dselRef.current
    if (tool === 'direct' && d && d.pts.length) { deletePoints(); return }
    if (!selRef.current.length) return
    setItems(sceneRef.current.items.filter(it => !selRef.current.includes(it.id))); setSel([]); setDsel(null)
  }
  const duplicate = () => {
    const items = [...sceneRef.current.items], ids: string[] = []
    for (let i = items.length - 1; i >= 0; i--) if (selRef.current.includes(items[i].id)) { const c = translate(reid(items[i]), 12, 12); items.splice(i + 1, 0, c); ids.push(c.id) }
    if (!ids.length) return
    setItems(items); setSel(ids)
  }
  const copy = () => { const its = sceneRef.current.items.filter(i => selRef.current.includes(i.id)); if (its.length) { localStorage.setItem(CLIP_KEY, JSON.stringify(its)); toast(`Copied ${its.length === 1 ? itemLabel(its[0]) : its.length + ' shapes'}`) } }
  const paste = () => {
    let its: Item[] = []
    try { its = JSON.parse(localStorage.getItem(CLIP_KEY) || '[]') } catch { /* empty */ }
    if (!its.length) return toast('Nothing copied yet')
    const add = its.map(i => translate(reid(i), 12, 12))
    localStorage.setItem(CLIP_KEY, JSON.stringify(add))
    setItems([...sceneRef.current.items, ...add]); setSel(add.map(a => a.id)); setToolS('select')
  }
  const group = () => {
    const items = sceneRef.current.items, chosen = items.filter(i => selRef.current.includes(i.id))
    if (chosen.length < 2) return
    const g: Item = { id: uid(), t: 'group', name: 'Group', items: chosen }
    const top = Math.max(...chosen.map(c => items.indexOf(c)))
    const out: Item[] = []
    items.forEach((it, i) => { if (!selRef.current.includes(it.id)) out.push(it); if (i === top) out.push(g) })
    setItems(out); setSel([g.id])
  }
  const ungroup = () => {
    const out: Item[] = [], ids: string[] = []
    for (const it of sceneRef.current.items) {
      if (selRef.current.includes(it.id) && it.t === 'group') { out.push(...it.items!); ids.push(...it.items!.map(c => c.id)) }
      else { out.push(it); if (selRef.current.includes(it.id)) ids.push(it.id) }
    }
    setItems(out); setSel(ids)
  }
  const order = (how: 'up' | 'down' | 'top' | 'bottom') => {
    const items = [...sceneRef.current.items], s = selRef.current
    if (!s.length) return
    if (how === 'top' || how === 'bottom') {
      const a = items.filter(i => s.includes(i.id)), b = items.filter(i => !s.includes(i.id))
      setItems(how === 'top' ? [...b, ...a] : [...a, ...b]); return
    }
    if (how === 'up') { for (let i = items.length - 2; i >= 0; i--) if (s.includes(items[i].id) && !s.includes(items[i + 1].id)) [items[i], items[i + 1]] = [items[i + 1], items[i]] }
    else { for (let i = 1; i < items.length; i++) if (s.includes(items[i].id) && !s.includes(items[i - 1].id)) [items[i], items[i - 1]] = [items[i - 1], items[i]] }
    setItems(items)
  }
  const align = (how: 'l' | 'c' | 'r' | 't' | 'm' | 'b') => {
    const its = sceneRef.current.items.filter(i => selRef.current.includes(i.id))
    if (!its.length) return
    const ref = its.length > 1 ? unionBox(its)! : { x: 0, y: 0, w: sceneRef.current.w, h: sceneRef.current.h }
    mapSel(it => {
      const b = bbox(it)
      const dx = how === 'l' ? ref.x - b.x : how === 'c' ? ref.x + ref.w / 2 - (b.x + b.w / 2) : how === 'r' ? ref.x + ref.w - (b.x + b.w) : 0
      const dy = how === 't' ? ref.y - b.y : how === 'm' ? ref.y + ref.h / 2 - (b.y + b.h / 2) : how === 'b' ? ref.y + ref.h - (b.y + b.h) : 0
      return translate(it, dx, dy)
    })
  }
  const distribute = (axis: 'h' | 'v') => {
    const its = sceneRef.current.items.filter(i => selRef.current.includes(i.id))
    if (its.length < 3) return toast('Pick 3 or more shapes to distribute')
    const bs = its.map(it => ({ it, b: bbox(it) })).sort((a, b) => (axis === 'h' ? a.b.x - b.b.x : a.b.y - b.b.y))
    const first = bs[0].b, last = bs[bs.length - 1].b
    const span = axis === 'h' ? last.x + last.w - first.x : last.y + last.h - first.y
    const total = bs.reduce((s, x) => s + (axis === 'h' ? x.b.w : x.b.h), 0)
    const gap = (span - total) / (bs.length - 1)
    let pos = axis === 'h' ? first.x : first.y
    const moved = new Map<string, Item>()
    for (const { it, b } of bs) { moved.set(it.id, translate(it, axis === 'h' ? pos - b.x : 0, axis === 'v' ? pos - b.y : 0)); pos += (axis === 'h' ? b.w : b.h) + gap }
    setItems(sceneRef.current.items.map(i => moved.get(i.id) || i))
  }
  const flip = (axis: 'h' | 'v') => { const b = selBox; if (!b) return; mapSel(it => scaleItem(it, axis === 'h' ? -1 : 1, axis === 'v' ? -1 : 1, b.x + b.w / 2, b.y + b.h / 2)) }
  const rotateBy = (deg: number) => { const b = selBox; if (!b || !deg) return; mapSel(it => rotateItem(it, deg, b.x + b.w / 2, b.y + b.h / 2)) }
  const convertToPath = () => {
    const d = dselRef.current
    if (tool === 'direct' && d) { setItems(mapItems(sceneRef.current.items, d.id, toPath)); return }
    mapSel(toPath)
  }
  const doBool = (op: BoolOp) => {
    const items = sceneRef.current.items, chosen = items.filter(i => selRef.current.includes(i.id))
    const r = booleanOp(op, chosen)
    if (!r || !r.subs?.length) return toast(r ? 'Those shapes don’t overlap' : 'Pick 2 or more closed shapes')
    const top = Math.max(...chosen.map(c => items.indexOf(c)))
    const out: Item[] = []
    items.forEach((it, i) => { if (!selRef.current.includes(it.id)) out.push(it); if (i === top) out.push(r) })
    setItems(out); setSel([r.id])
  }
  const nudge = (dx: number, dy: number) => {
    const d = dselRef.current
    if (tool === 'direct' && d && d.pts.length) { setItems(mapItems(sceneRef.current.items, d.id, it => moveAnchors(it, d.pts, dx, dy)), undefined, 'nudge'); return }
    if (selRef.current.length) mapSel(it => translate(it, dx, dy), 'nudge')
  }
  const selectAll = () => { setSel(sceneRef.current.items.filter(i => !i.locked && !i.hidden).map(i => i.id)); setToolS('select'); setDsel(null) }

  /* ---------- point editing ---------- */
  function moveAnchors(it: Item, keys: string[], dx: number, dy: number): Item {
    const o = clone(it)
    if (o.t === 'line' || o.t === 'dim') {
      if (keys.includes('p1')) { o.x1! += dx; o.y1! += dy }
      if (keys.includes('p2')) { o.x2! += dx; o.y2! += dy }
      return o
    }
    if (o.t !== 'path') return o
    for (const k of keys) {
      const [si, i] = k.split(':').map(Number), p = o.subs![si]?.pts[i]
      if (!p) continue
      p.x += dx; p.y += dy
      if (p.ix != null) { p.ix += dx; p.iy! += dy }
      if (p.ox != null) { p.ox += dx; p.oy! += dy }
    }
    return o
  }
  const deletePoints = () => {
    const d = dselRef.current; if (!d) return
    const it = findItem(sceneRef.current.items, d.id); if (!it || it.t !== 'path') return
    const o = clone(it)
    const rm = new Set(d.pts)
    o.subs = o.subs!.map((s, si) => ({ ...s, pts: s.pts.filter((_, i) => !rm.has(`${si}:${i}`)) })).filter(s => s.pts.length > 1)
    o.subs.forEach(s => { if (s.pts.length < 3) s.closed = false })
    if (!o.subs.length) { setItems(mapItems(sceneRef.current.items, d.id, () => null)); setDsel(null); return }
    setItems(mapItems(sceneRef.current.items, d.id, () => o)); setDsel({ id: d.id, pts: [] })
  }
  const togglePointType = (keys?: string[]) => {
    const d = dselRef.current; if (!d) return
    const ks = keys || d.pts
    const it = findItem(sceneRef.current.items, d.id); if (!it || it.t !== 'path' || !ks.length) return
    const o = clone(it)
    const first = ks[0].split(':').map(Number), fp = o.subs![first[0]].pts[first[1]]
    const makeSmooth = !(fp.ix != null || fp.ox != null)
    for (const k of ks) { const [si, i] = k.split(':').map(Number); const s = o.subs![si]; if (!s?.pts[i]) continue; if (makeSmooth) smoothNode(s, i); else cornerNode(s.pts[i]) }
    setItems(mapItems(sceneRef.current.items, d.id, () => o))
  }
  const toggleClosed = () => {
    const d = dselRef.current; if (!d) return
    setItems(mapItems(sceneRef.current.items, d.id, it => { if (it.t !== 'path') return it; const o = clone(it); const anyOpen = o.subs!.some(s => !s.closed); o.subs!.forEach(s => { s.closed = anyOpen && s.pts.length > 2 }); return o }))
  }

  /* ---------- pen ---------- */
  function finishPen() {
    const id = penRef.current; setPenId(null); setHover(null)
    if (!id) return
    const it = findItem(sceneRef.current.items, id)
    if (!it) return
    const o = clone(it), s = o.subs![o.subs!.length - 1]
    // drop the duplicate point a double-click leaves behind
    while (s.pts.length > 1 && dist(s.pts[s.pts.length - 1], s.pts[s.pts.length - 2]) < 1.5 / viewRef.current.z) s.pts.pop()
    if (s.pts.length < 2) { setScene({ ...sceneRef.current, items: sceneRef.current.items.filter(i => i.id !== id) }); persist(sceneRef.current); return }
    setScene({ ...sceneRef.current, items: mapItems(sceneRef.current.items, id, () => o) }); persist(sceneRef.current)
    setSel([id])
  }

  /* ---------- text ---------- */
  const editRef = useRef<{ id: string; orig: Scene; isNew: boolean } | null>(null)
  const startTextEdit = (id: string, isNew: boolean, orig: Scene) => { editRef.current = { id, orig, isNew }; setEditText(editRef.current) }
  const endTextEdit = (value: string | null) => {
    const e = editRef.current; if (!e) return
    editRef.current = null
    setEditText(null)
    const it = findItem(sceneRef.current.items, e.id)
    if (!it) return
    if (value == null) { if (e.isNew) setScene(e.orig); return }
    if (!value.trim()) { if (e.isNew) setScene(e.orig); else setItems(sceneRef.current.items.filter(i => i.id !== e.id), e.orig); return }
    const next = { ...sceneRef.current, items: mapItems(sceneRef.current.items, e.id, x => ({ ...x, text: value })) }
    commit(next, e.orig); setSel([topOf(next.items, e.id)!.id])
  }

  /* ---------- image ---------- */
  const placeImage = async () => {
    const f = await pickImage(); if (!f) return
    try {
      const a = await saveImage(f, f.name || 'trace')
      const s = sceneRef.current, k = Math.min((s.w * 0.9) / a.w, (s.h * 0.9) / a.h, 1)
      const w = a.w * k, h = a.h * k
      const it = newItem('image', drawStyle, { x: (s.w - w) / 2, y: (s.h - h) / 2, w, h, assetId: a.id, rot: 0, name: 'Trace image' })
      setItems([...s.items, it]); setSel([it.id]); setToolS('select'); setDsel(null)
      toast('Image placed at 60% opacity. Lock it in Layers to trace over it.')
    } catch (e: any) { toast('Couldn’t add the image: ' + e.message) }
  }

  /* ---------- pointer handling ---------- */
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const drag = useRef<Drag>(null)
  const lastTap = useRef({ t: 0, x: 0, y: 0 })
  const cancelDrag = () => {
    const d = drag.current; drag.current = null
    if (d?.orig) setScene(d.orig)
    setMarquee(null); setPencil(null); setRotInfo('')
  }

  const onDown = (e: React.PointerEvent) => {
    if (editText) return
    // keep focus where we put it (a new text box), and commit any half-typed number field
    e.preventDefault()
    const ae = document.activeElement as HTMLElement | null
    if (ae && ae !== document.body && !ae.classList.contains('dz-textedit')) ae.blur()
    const svg = svgRef.current!
    try { svg.setPointerCapture(e.pointerId) } catch { /* ignore */ }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      cancelDrag()
      const [a, b] = [...pointers.current.values()], r = svg.getBoundingClientRect()
      drag.current = { k: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, m0: { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top }, v0: viewRef.current }
      return
    }
    if (pointers.current.size > 2) return
    const w = toWorld(e.clientX, e.clientY)
    const target = e.target as Element
    const now = Date.now(), isDouble = now - lastTap.current.t < 320 && Math.hypot(e.clientX - lastTap.current.x, e.clientY - lastTap.current.y) < 12
    lastTap.current = { t: isDouble ? 0 : now, x: e.clientX, y: e.clientY }
    if (e.button === 1 || space.current || tool === 'hand' || readOnly) { drag.current = { k: 'pan', sx: e.clientX, sy: e.clientY, v0: viewRef.current }; return }
    if (e.button === 2) return
    const s = sceneRef.current
    const hEl = target.closest('[data-h]') as HTMLElement | null
    const topEl = target.closest('[data-top]') as HTMLElement | null
    const leafEl = target.closest('[data-iid]') as HTMLElement | null
    const topId = topEl?.getAttribute('data-top') || null, leafId = leafEl?.getAttribute('data-iid') || null

    if (isDouble && onDouble(topId, leafId, target)) return

    if (tool === 'select') {
      if (hEl) {
        const h = hEl.getAttribute('data-h')!, box = unionBox(s.items.filter(i => selRef.current.includes(i.id)))
        if (h === 'rot' && box) { const c = { x: box.x + box.w / 2, y: box.y + box.h / 2 }; drag.current = { k: 'rotate', orig: s, c, a0: Math.atan2(w.y - c.y, w.x - c.x) }; return }
        if ((h === 'p1' || h === 'p2' || h === 'off') && selRef.current.length === 1) { drag.current = { k: 'end', orig: s, id: selRef.current[0], h, snap: snapper(new Set(selRef.current)) }; return }
        if (box) { drag.current = { k: 'scale', orig: s, h, box, snap: snapper(new Set(selRef.current)) }; return }
      }
      if (topId) {
        let next = selRef.current
        if (e.shiftKey) next = next.includes(topId) ? next.filter(x => x !== topId) : [...next, topId]
        else if (!next.includes(topId)) next = [topId]
        setSel(next)
        if (next.includes(topId)) drag.current = { k: 'move', orig: s, ids: next, start: w, box: unionBox(s.items.filter(i => next.includes(i.id))), moved: false }
        return
      }
      drag.current = { k: 'marquee', a: w, add: e.shiftKey ? selRef.current : [] }
      if (!e.shiftKey) setSel([])
      return
    }
    if (tool === 'direct') {
      const d = dselRef.current
      const aEl = target.closest('[data-a]') as HTMLElement | null
      const hdEl = target.closest('[data-hd]') as HTMLElement | null
      if (d && hdEl) { const [si, i, which] = hdEl.getAttribute('data-hd')!.split(':'); drag.current = { k: 'handle', orig: s, id: d.id, si: +si, i: +i, which }; return }
      if (d && aEl) {
        const key = aEl.getAttribute('data-a')!
        let pts = d.pts
        if (e.shiftKey) pts = pts.includes(key) ? pts.filter(x => x !== key) : [...pts, key]
        else if (!pts.includes(key)) pts = [key]
        setDsel({ id: d.id, pts })
        const it = findItem(s.items, d.id)!
        drag.current = { k: 'anchor', orig: s, id: d.id, keys: pts, key, start: anchorPos(it, key), snap: snapper(new Set([d.id])) }
        return
      }
      if (d && target.closest('[data-seg]')) {
        const it = findItem(s.items, d.id)
        if (it?.t === 'path') {
          const n = nearestSeg(it.subs!, w)
          if (n && n.d < 14 / viewRef.current.z) {
            const o = clone(it), idx = splitAt(o.subs![n.si], n.i, n.t), key = `${n.si}:${idx}`
            const live = { ...s, items: mapItems(s.items, d.id, () => o) }
            setScene(live); setDsel({ id: d.id, pts: [key] })
            drag.current = { k: 'anchor', orig: s, id: d.id, keys: [key], key, start: { x: o.subs![n.si].pts[idx].x, y: o.subs![n.si].pts[idx].y }, base: live, snap: snapper(new Set([d.id])), added: true }
            return
          }
        }
      }
      if (leafId) {
        const leaf = findItem(s.items, leafId)
        if (leaf && !leaf.locked) {
          setDsel({ id: leafId, pts: [] }); setSel([topId || leafId])
          drag.current = { k: 'moveleaf', orig: s, id: leafId, start: w, moved: false }
          return
        }
      }
      if (d) { drag.current = { k: 'marquee', a: w, add: e.shiftKey ? d.pts : [], points: true }; if (!e.shiftKey) setDsel({ id: d.id, pts: [] }) }
      else setDsel(null)
      return
    }
    if (tool === 'pen') {
      const snap = snapper(new Set())
      const p = snap(w, e.altKey)
      const pid = penRef.current, cur = pid ? findItem(s.items, pid) : null
      if (cur && cur.t === 'path') {
        const o = clone(cur), sub = o.subs![o.subs!.length - 1]
        if (sub.pts.length >= 2 && dist(sub.pts[0], w) < (coarse ? 16 : 9) / viewRef.current.z) {
          sub.closed = true
          commit({ ...s, items: mapItems(s.items, pid!, () => o) })
          setPenId(null); setHover(null); setSel([pid!])
          return
        }
        sub.pts.push({ x: p.x, y: p.y })
        setScene({ ...s, items: mapItems(s.items, pid!, () => o) })
        drag.current = { k: 'pen', orig: s, id: pid, at: p, sx: e.clientX, sy: e.clientY }
        return
      }
      const it = newItem('path', drawStyle, { subs: [{ pts: [{ x: p.x, y: p.y }], closed: false }], fill: 'none' })
      setScene({ ...s, items: [...s.items, it] }); setPenId(it.id); setSel([])
      drag.current = { k: 'pen', orig: s, id: it.id, at: p, sx: e.clientX, sy: e.clientY }
      return
    }
    if (tool === 'pencil') { drag.current = { k: 'pencil', pts: [w] }; setPencil([w]); return }
    if (tool === 'text') {
      const p = snapper(new Set())(w, e.altKey)
      const it = newItem('text', drawStyle, { x: p.x, y: p.y + 6, text: '', rot: 0 })
      const orig = s
      setScene({ ...s, items: [...s.items, it] })
      startTextEdit(it.id, true, orig)
      drag.current = null
      return
    }
    // shape tools
    const snap = snapper(new Set())
    const a = snap(w, e.altKey)
    const t = tool === 'arrow' ? 'line' : tool
    const extra: Partial<Item> = t === 'line' || t === 'dim' ? { x1: a.x, y1: a.y, x2: a.x, y2: a.y, a1: tool === 'arrow' || undefined } : { x: a.x, y: a.y, w: 0, h: 0, rot: 0, ...(t === 'rect' ? { rx: 0 } : {}), ...(t === 'poly' ? { sides: 6, star: 0 } : {}) }
    const it = newItem(t as any, drawStyle, extra)
    setScene({ ...s, items: [...s.items, it] })
    drag.current = { k: 'create', orig: s, id: it.id, a, sx: e.clientX, sy: e.clientY, snap, tool }
  }

  function anchorPos(it: Item, key: string): Pt {
    if (key === 'p1') return { x: it.x1!, y: it.y1! }
    if (key === 'p2') return { x: it.x2!, y: it.y2! }
    const [si, i] = key.split(':').map(Number), p = it.subs![si].pts[i]
    return { x: p.x, y: p.y }
  }

  function onDouble(topId: string | null, leafId: string | null, target: Element): boolean {
    if (readOnly) return false
    if (tool === 'pen' && penRef.current) { finishPen(); return true }
    if (tool === 'direct' && dselRef.current) {
      const aEl = target.closest('[data-a]')
      if (aEl) { togglePointType([aEl.getAttribute('data-a')!]); return true }
    }
    if ((tool === 'select' || tool === 'direct') && leafId) {
      const leaf = findItem(sceneRef.current.items, leafId)
      if (leaf?.t === 'text' && !leaf.locked) { startTextEdit(leaf.id, false, sceneRef.current); return true }
      if (tool === 'select' && leaf && !leaf.locked) { setSel([topId || leafId]); setDsel({ id: leafId, pts: [] }); setToolS('direct'); return true }
    }
    return false
  }

  const onMove = (e: React.PointerEvent) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const d = drag.current
    if (!d) { if (tool === 'pen' && penRef.current) setHover(toWorld(e.clientX, e.clientY)); return }
    if (d.k === 'pinch') {
      if (pointers.current.size < 2) return
      const [a, b] = [...pointers.current.values()], r = svgRef.current!.getBoundingClientRect()
      const m = { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top }
      const z = Math.max(0.05, Math.min(16, d.v0.z * (Math.hypot(a.x - b.x, a.y - b.y) / d.d0)))
      const wx = (d.m0.x - d.v0.x) / d.v0.z, wy = (d.m0.y - d.v0.y) / d.v0.z
      userView({ z, x: m.x - wx * z, y: m.y - wy * z })
      return
    }
    if (d.k === 'pan') { userView({ ...d.v0, x: d.v0.x + e.clientX - d.sx, y: d.v0.y + e.clientY - d.sy }); return }
    const w = toWorld(e.clientX, e.clientY)
    const s0: Scene = d.orig
    switch (d.k) {
      case 'move': {
        let dx = w.x - d.start.x, dy = w.y - d.start.y
        if (!d.moved && Math.hypot(dx, dy) * viewRef.current.z < 3) return
        d.moved = true
        if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0 }
        if (s0.snap && !e.altKey && d.box) { const g = s0.grid; dx = Math.round((d.box.x + dx) / g) * g - d.box.x; dy = Math.round((d.box.y + dy) / g) * g - d.box.y }
        setScene({ ...s0, items: s0.items.map(it => (d.ids.includes(it.id) ? translate(it, dx, dy) : it)) })
        break
      }
      case 'moveleaf': {
        let dx = w.x - d.start.x, dy = w.y - d.start.y
        if (!d.moved && Math.hypot(dx, dy) * viewRef.current.z < 4) return
        d.moved = true
        if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0 }
        setScene({ ...s0, items: mapItems(s0.items, d.id, it => translate(it, dx, dy)) })
        break
      }
      case 'scale': {
        const b: Box = d.box, h: string = d.h
        const p = d.snap(w, e.altKey)
        const ax = h.includes('w') ? b.x + b.w : h.includes('e') ? b.x : b.x + b.w / 2
        const ay = h.includes('n') ? b.y + b.h : h.includes('s') ? b.y : b.y + b.h / 2
        const hx = h.includes('w') ? b.x : b.x + b.w, hy = h.includes('n') ? b.y : b.y + b.h
        let sx = h.includes('w') || h.includes('e') ? (p.x - ax) / ((hx - ax) || 1) : 1
        let sy = h.includes('n') || h.includes('s') ? (p.y - ay) / ((hy - ay) || 1) : 1
        if (e.shiftKey && h.length === 2) { const k = Math.max(Math.abs(sx), Math.abs(sy)); sx = Math.sign(sx || 1) * k; sy = Math.sign(sy || 1) * k }
        const fix = (v: number) => (Math.abs(v) < 0.01 ? 0.01 * (Math.sign(v) || 1) : v)
        sx = fix(sx); sy = fix(sy)
        setScene({ ...s0, items: s0.items.map(it => (selRef.current.includes(it.id) ? scaleItem(it, sx, sy, ax, ay) : it)) })
        break
      }
      case 'rotate': {
        let deg = ((Math.atan2(w.y - d.c.y, w.x - d.c.x) - d.a0) * 180) / Math.PI
        if (e.shiftKey || coarse) deg = Math.round(deg / 15) * 15
        deg = Math.round(deg * 10) / 10
        setRotInfo(`${deg > 0 ? '+' : ''}${Math.round(deg)}°`)
        setScene({ ...s0, items: s0.items.map(it => (selRef.current.includes(it.id) ? rotateItem(it, deg, d.c.x, d.c.y) : it)) })
        break
      }
      case 'end': {
        const it = findItem(s0.items, d.id)!
        let p = d.snap(w, e.altKey)
        if (d.h === 'off') {
          const g = dimGeom(it)
          const off = (w.x - g.p1.x) * g.nx + (w.y - g.p1.y) * g.ny
          setScene({ ...s0, items: mapItems(s0.items, d.id, x => ({ ...x, off: Math.round(off) })) })
          break
        }
        const other = d.h === 'p1' ? { x: it.x2!, y: it.y2! } : { x: it.x1!, y: it.y1! }
        if (e.shiftKey) p = constrain45(other, w)
        setScene({ ...s0, items: mapItems(s0.items, d.id, x => (d.h === 'p1' ? { ...x, x1: p.x, y1: p.y } : { ...x, x2: p.x, y2: p.y })) })
        break
      }
      case 'marquee': {
        const b = { x: Math.min(d.a.x, w.x), y: Math.min(d.a.y, w.y), w: Math.abs(w.x - d.a.x), h: Math.abs(w.y - d.a.y) }
        setMarquee(b)
        const inter = (r: Box) => r.x <= b.x + b.w && r.x + r.w >= b.x && r.y <= b.y + b.h && r.y + r.h >= b.y
        if (d.points) {
          const dd = dselRef.current; if (!dd) break
          const it = findItem(sceneRef.current.items, dd.id); if (!it) break
          const keys: string[] = []
          if (it.t === 'path') it.subs!.forEach((s, si) => s.pts.forEach((p, i) => { if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) keys.push(`${si}:${i}`) }))
          setDsel({ id: dd.id, pts: Array.from(new Set([...d.add, ...keys])) })
        } else {
          const hit = sceneRef.current.items.filter(it => !it.hidden && !it.locked && inter(bbox(it))).map(it => it.id)
          setSel(Array.from(new Set([...d.add, ...hit])))
        }
        break
      }
      case 'create': {
        let b = d.snap(w, e.altKey)
        const a: Pt = d.a
        const it = findItem(s0.items, d.id) || findItem(sceneRef.current.items, d.id)!
        let up: Partial<Item>
        if (d.tool === 'line' || d.tool === 'arrow' || d.tool === 'dim') { if (e.shiftKey) b = constrain45(a, b); up = { x2: b.x, y2: b.y } }
        else {
          let wd = b.x - a.x, ht = b.y - a.y
          if (e.shiftKey) { const k = Math.max(Math.abs(wd), Math.abs(ht)); wd = Math.sign(wd || 1) * k; ht = Math.sign(ht || 1) * k }
          up = { x: Math.min(a.x, a.x + wd), y: Math.min(a.y, a.y + ht), w: Math.abs(wd), h: Math.abs(ht) }
        }
        setScene({ ...s0, items: [...s0.items, { ...it, ...up }] })
        break
      }
      case 'pen': {
        if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return
        const it = findItem(sceneRef.current.items, d.id)!
        const o = clone(it), sub = o.subs![o.subs!.length - 1], p = sub.pts[sub.pts.length - 1]
        p.ox = w.x; p.oy = w.y; p.ix = 2 * p.x - w.x; p.iy = 2 * p.y - w.y; p.s = 1
        setScene({ ...sceneRef.current, items: mapItems(sceneRef.current.items, d.id, () => o) })
        break
      }
      case 'pencil': { d.pts.push(w); setPencil([...d.pts]); break }
      case 'anchor': {
        const base: Scene = d.base || s0
        const it = findItem(base.items, d.id)!
        let p = d.snap(w, e.altKey)
        if (e.shiftKey && (it.t === 'line' || it.t === 'dim')) p = constrain45(d.key === 'p1' ? { x: it.x2!, y: it.y2! } : { x: it.x1!, y: it.y1! }, w)
        const dx = p.x - d.start.x, dy = p.y - d.start.y
        setScene({ ...base, items: mapItems(base.items, d.id, x => moveAnchors(x, d.keys, dx, dy)) })
        break
      }
      case 'handle': {
        const o = clone(findItem(s0.items, d.id)!)
        const n: PNode = o.subs![d.si].pts[d.i]
        const ww = w
        if (d.which === 'i') { n.ix = ww.x; n.iy = ww.y } else { n.ox = ww.x; n.oy = ww.y }
        if (e.altKey) delete n.s
        else if (n.s) {
          const ox = d.which === 'i' ? 'ox' : 'ix', oy = d.which === 'i' ? 'oy' : 'iy'
          const L = (n as any)[ox] != null ? Math.hypot((n as any)[ox] - n.x, (n as any)[oy] - n.y) : Math.hypot(ww.x - n.x, ww.y - n.y)
          const vx = n.x - ww.x, vy = n.y - ww.y, vl = Math.hypot(vx, vy) || 1
          ;(n as any)[ox] = n.x + (vx / vl) * L; (n as any)[oy] = n.y + (vy / vl) * L
        }
        setScene({ ...s0, items: mapItems(s0.items, d.id, () => o) })
        break
      }
    }
  }

  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    const d = drag.current
    if (!d) return
    if (d.k === 'pinch') { if (pointers.current.size < 2) drag.current = null; return }
    drag.current = null
    const cur = sceneRef.current
    switch (d.k) {
      case 'move': case 'moveleaf': if (d.moved) commit(cur, d.orig); break
      case 'scale': case 'rotate': case 'end': case 'handle': commit(cur, d.orig); setRotInfo(''); break
      case 'anchor': if (d.added || cur !== (d.base || d.orig)) commit(cur, d.orig); break
      case 'marquee': setMarquee(null); break
      case 'pen': commit(cur, d.orig); break
      case 'create': {
        const tiny = Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5
        let next = cur
        if (tiny) {
          const a: Pt = d.a, s = d.orig as Scene
          const def: Partial<Item> = d.tool === 'line' || d.tool === 'arrow' ? { x2: a.x + 96, y2: a.y } : d.tool === 'dim' ? { x2: a.x + s.ppu * 4, y2: a.y } : d.tool === 'rect' ? { x: a.x - 48, y: a.y - 32, w: 96, h: 64 } : { x: a.x - 40, y: a.y - 40, w: 80, h: 80 }
          next = { ...cur, items: mapItems(cur.items, d.id, it => ({ ...it, ...def })) }
        }
        commit(next, d.orig); setSel([d.id]); setToolS('select')
        break
      }
      case 'pencil': {
        setPencil(null)
        if (d.pts.length < 2) break
        const sub = fitFreehand(d.pts, Math.max(0.8, 1.6 / viewRef.current.z))
        const it = newItem('path', drawStyle, { subs: [sub], fill: sub.closed ? drawStyle.fill : 'none' })
        commit({ ...cur, items: [...cur.items, it] }); setSel([it.id])
        break
      }
    }
  }

  function constrain45(o: Pt, p: Pt): Pt {
    const a = Math.round(Math.atan2(p.y - o.y, p.x - o.x) / (Math.PI / 4)) * (Math.PI / 4), L = dist(o, p)
    return { x: o.x + Math.cos(a) * L, y: o.y + Math.sin(a) * L }
  }

  /* ---------- keyboard ---------- */
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {})
  keyRef.current = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement
    if (editText || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) return
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase()
    const stop = () => { e.preventDefault(); e.stopPropagation() }
    if (e.key === ' ') { space.current = true; stop(); bump(x => x + 1); return }
    if (mod && k === 'z') { stop(); if (e.shiftKey) redo(); else undo(); return }
    if (mod && k === 'y') { stop(); redo(); return }
    if (mod && (k === '0')) { stop(); fit(); return }
    if (mod && (k === '=' || k === '+')) { stop(); zoomAt(1.25); return }
    if (mod && k === '-') { stop(); zoomAt(0.8); return }
    if (readOnly) { if (k === 'escape') { stop(); close() } return }
    if (mod && k === 'g') { stop(); if (e.shiftKey) ungroup(); else group(); return }
    if (mod && k === 'd') { stop(); duplicate(); return }
    if (mod && k === 'c') { stop(); copy(); return }
    if (mod && k === 'x') { stop(); copy(); del(); return }
    if (mod && k === 'v') { stop(); paste(); return }
    if (mod && k === 'a') { stop(); selectAll(); return }
    if (mod) return
    if (e.key === 'Delete' || e.key === 'Backspace') { stop(); del(); return }
    if (e.key === 'Enter') { if (penRef.current) { stop(); finishPen() } return }
    if (e.key === 'Escape') {
      stop()
      if (penRef.current) finishPen()
      else if (dselRef.current?.pts.length) setDsel({ ...dselRef.current, pts: [] })
      else if (selRef.current.length || dselRef.current) { setSel([]); setDsel(null) }
      else if (tool !== 'select') setTool('select')
      else close()
      return
    }
    const step = e.shiftKey ? 10 : 1
    if (e.key.startsWith('Arrow')) { stop(); nudge(k === 'arrowleft' ? -step : k === 'arrowright' ? step : 0, k === 'arrowup' ? -step : k === 'arrowdown' ? step : 0); return }
    if (e.key === ']') { stop(); order(e.shiftKey ? 'top' : 'up'); return }
    if (e.key === '[') { stop(); order(e.shiftKey ? 'bottom' : 'down'); return }
    if (KEYMAP[k] && !e.altKey) { stop(); setTool(KEYMAP[k]) }
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => keyRef.current(e)
    const up = (e: KeyboardEvent) => { if (e.key === ' ') { space.current = false; bump(x => x + 1) } }
    window.addEventListener('keydown', down, true); window.addEventListener('keyup', up, true)
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    return () => { window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true) }
  }, [])

  /* ---------- style ---------- */
  const styleTargets = (): Item[] => {
    if (tool === 'direct' && dItem) return leaves(dItem)
    return selItems.flatMap(leaves)
  }
  const cur = styleTargets()[0]
  const styleVal: DrawStyle & { a0?: boolean; a1?: boolean } = cur ? { fill: cur.fill || 'none', stroke: cur.stroke || 'none', sw: cur.sw ?? 1, dash: cur.dash || '', opacity: cur.opacity ?? 1, a0: cur.a0, a1: cur.a1 } : drawStyle
  const applyStyle = (patch: Partial<Item>, key = '') => {
    const ts = styleTargets()
    if (!ts.length) {
      const ds = { ...drawStyle, ...patch } as DrawStyle
      setDrawStyle(ds); localStorage.setItem(STYLE_KEY, JSON.stringify({ fill: ds.fill, stroke: ds.stroke, sw: ds.sw, dash: ds.dash, opacity: ds.opacity }))
      return
    }
    let items = sceneRef.current.items
    for (const t of ts) items = mapItems(items, t.id, it => ({ ...it, ...patch }))
    setItems(items, undefined, key)
    // new shapes follow the last style you picked
    const ds = { ...drawStyle }
    for (const k of ['fill', 'stroke', 'sw', 'dash', 'opacity'] as const) if (k in patch) (ds as any)[k] = (patch as any)[k]
    setDrawStyle(ds); localStorage.setItem(STYLE_KEY, JSON.stringify(ds))
  }
  const setProp = (id: string, patch: Partial<Item>, key = '') => setItems(mapItems(sceneRef.current.items, id, it => ({ ...it, ...patch })), undefined, key)
  const setDoc = (patch: Partial<Scene>, key = '') => commit({ ...sceneRef.current, ...patch }, undefined, key)
  const fitToContent = () => {
    const s = sceneRef.current, b = unionBox(s.items)
    if (!b) return toast('Draw something first')
    const pad = 16
    const items = s.items.map(it => translate(it, pad - b.x, pad - b.y))
    const next = { ...s, items, w: Math.ceil(b.w + pad * 2), h: Math.ceil(b.h + pad * 2) }
    commit(next); setTimeout(() => fit({ x: 0, y: 0, w: next.w, h: next.h }), 0)
  }

  /* ---------- exports ---------- */
  const doExport = async (kind: 'svg' | 'png') => {
    setExportOpen(false); setPanel('')
    try {
      const s = sceneRef.current, name = fileName(caption || title)
      if (kind === 'svg') {
        if (isNative) { const r = await saveTextFile(name + '.svg', await sceneToSVG(s), 'image/svg+xml'); toast(`Saved to ${r.where}`, r.share ? { label: 'Share', run: r.share } : undefined) }
        else download(new Blob([await sceneToSVG(s)], { type: 'image/svg+xml' }), name + '.svg')
      } else {
        if (isNative) return toast('PNG export works in the web version for now. SVG (vector) saves here.')
        download(await sceneToPNG(s, 2), name + '.png')
      }
    } catch (e: any) { toast('Export failed: ' + e.message) }
  }

  /* ---------- overlays ---------- */
  const z = view.z
  const hs = (coarse ? 7 : 4.5) / z, hitR = (coarse ? 16 : 7) / z, hitW = (coarse ? 22 : 10) / z
  const overlay: ReactNode[] = []
  if (tool === 'select' && selBox && !editText) {
    const single = selItems.length === 1 ? selItems[0] : null
    selItems.forEach(it => { if (selItems.length > 1) { const b = bbox(it); overlay.push(<rect key={'sb' + it.id} x={b.x} y={b.y} width={b.w} height={b.h} className="dz-ol thin" />) } })
    if (single && (single.t === 'line' || single.t === 'dim')) {
      overlay.push(<path key="lo" d={`M${single.x1} ${single.y1} L${single.x2} ${single.y2}`} className="dz-ol" />)
      const pts: [string, Pt][] = [['p1', { x: single.x1!, y: single.y1! }], ['p2', { x: single.x2!, y: single.y2! }]]
      if (single.t === 'dim') pts.push(['off', dimGeom(single).mid])
      pts.forEach(([h, p]) => overlay.push(<g key={h} data-h={h} className="dz-h"><circle cx={p.x} cy={p.y} r={hitR} className="dz-hit" /><circle cx={p.x} cy={p.y} r={hs * 1.1} className={h === 'off' ? 'dz-hdl lav' : 'dz-hdl'} /></g>))
    } else {
      const b = selBox
      overlay.push(<rect key="box" x={b.x} y={b.y} width={b.w} height={b.h} className="dz-ol" />)
      const hp: [string, number, number][] = [['nw', b.x, b.y], ['n', b.x + b.w / 2, b.y], ['ne', b.x + b.w, b.y], ['e', b.x + b.w, b.y + b.h / 2], ['se', b.x + b.w, b.y + b.h], ['s', b.x + b.w / 2, b.y + b.h], ['sw', b.x, b.y + b.h], ['w', b.x, b.y + b.h / 2]]
      const ry = b.y - 26 / z
      overlay.push(<line key="stem" x1={b.x + b.w / 2} y1={b.y} x2={b.x + b.w / 2} y2={ry} className="dz-ol thin" />)
      overlay.push(<g key="rot" data-h="rot" className="dz-h rot"><circle cx={b.x + b.w / 2} cy={ry} r={hitR} className="dz-hit" /><circle cx={b.x + b.w / 2} cy={ry} r={hs * 1.1} className="dz-hdl lav" /></g>)
      hp.forEach(([h, x, y]) => overlay.push(<g key={h} data-h={h} className={`dz-h c-${h}`}><circle cx={x} cy={y} r={hitR} className="dz-hit" /><rect x={x - hs} y={y - hs} width={hs * 2} height={hs * 2} className="dz-hdl" /></g>))
    }
  }
  if (tool === 'direct' && dItem && !dItem.hidden) {
    const it = dItem
    if (it.t === 'path') {
      overlay.push(<path key="seghit" d={subsD(it.subs!)} data-seg="1" className="dz-seghit" strokeWidth={hitW} />)
      overlay.push(<path key="segol" d={subsD(it.subs!)} className="dz-ol" />)
      const selKeys = new Set(dsel!.pts)
      const showH = new Set<string>()
      it.subs!.forEach((s, si) => s.pts.forEach((_, i) => {
        if (selKeys.has(`${si}:${i}`) || it.subs!.reduce((n, x) => n + x.pts.length, 0) <= 12) {
          showH.add(`${si}:${i}`)
          const n = s.pts.length
          if (i > 0 || s.closed) showH.add(`${si}:${(i - 1 + n) % n}`)
          if (i < n - 1 || s.closed) showH.add(`${si}:${(i + 1) % n}`)
        }
      }))
      it.subs!.forEach((s, si) => s.pts.forEach((p, i) => {
        const key = `${si}:${i}`
        if (showH.has(key)) {
          if (p.ix != null) overlay.push(<g key={'hi' + key}><line x1={p.x} y1={p.y} x2={p.ix} y2={p.iy} className="dz-hline" /><g data-hd={`${si}:${i}:i`} className="dz-h"><circle cx={p.ix} cy={p.iy} r={hitR} className="dz-hit" /><circle cx={p.ix} cy={p.iy} r={hs * 0.85} className="dz-hh" /></g></g>)
          if (p.ox != null) overlay.push(<g key={'ho' + key}><line x1={p.x} y1={p.y} x2={p.ox} y2={p.oy} className="dz-hline" /><g data-hd={`${si}:${i}:o`} className="dz-h"><circle cx={p.ox} cy={p.oy} r={hitR} className="dz-hit" /><circle cx={p.ox} cy={p.oy} r={hs * 0.85} className="dz-hh" /></g></g>)
        }
      }))
      it.subs!.forEach((s, si) => s.pts.forEach((p, i) => {
        const key = `${si}:${i}`, on = selKeys.has(key)
        overlay.push(<g key={'a' + key} data-a={key} className="dz-h" data-testid="dz-anchor"><circle cx={p.x} cy={p.y} r={hitR} className="dz-hit" /><rect x={p.x - hs} y={p.y - hs} width={hs * 2} height={hs * 2} className={`dz-anc ${on ? 'on' : ''} ${p.s ? 'sm' : ''}`} transform={p.s ? `rotate(45 ${p.x} ${p.y})` : undefined} /></g>)
      }))
    } else if (it.t === 'line' || it.t === 'dim') {
      overlay.push(<path key="lo" d={`M${it.x1} ${it.y1} L${it.x2} ${it.y2}`} className="dz-ol" />)
      ;([['p1', it.x1!, it.y1!], ['p2', it.x2!, it.y2!]] as const).forEach(([k, x, y]) => overlay.push(<g key={k} data-a={k} className="dz-h"><circle cx={x} cy={y} r={hitR} className="dz-hit" /><rect x={x - hs} y={y - hs} width={hs * 2} height={hs * 2} className={`dz-anc ${dsel!.pts.includes(k) ? 'on' : ''}`} /></g>))
    } else {
      const b = bbox(it)
      overlay.push(<rect key="db" x={b.x} y={b.y} width={b.w} height={b.h} className="dz-ol thin" />)
    }
  }
  if (tool === 'pen' && penId) {
    const it = findItem(scene.items, penId)
    if (it?.t === 'path') {
      const s = it.subs![it.subs!.length - 1], last = s.pts[s.pts.length - 1]
      if (hover && last && !drag.current) {
        const d = last.ox != null ? `M${last.x} ${last.y} C${last.ox} ${last.oy} ${hover.x} ${hover.y} ${hover.x} ${hover.y}` : `M${last.x} ${last.y} L${hover.x} ${hover.y}`
        overlay.push(<path key="rb" d={d} className="dz-ol" />)
      }
      s.pts.forEach((p, i) => {
        if (p.ox != null && i === s.pts.length - 1) overlay.push(<g key={'ph' + i}><line x1={p.ix} y1={p.iy} x2={p.ox} y2={p.oy} className="dz-hline" /><circle cx={p.ox} cy={p.oy} r={hs * 0.8} className="dz-hh" /><circle cx={p.ix} cy={p.iy} r={hs * 0.8} className="dz-hh" /></g>)
        const closeHint = i === 0 && s.pts.length > 1 && hover && dist(p, hover) < (coarse ? 16 : 9) / z
        overlay.push(<rect key={'pp' + i} x={p.x - hs} y={p.y - hs} width={hs * 2} height={hs * 2} className={`dz-anc ${i === s.pts.length - 1 ? 'on' : ''} ${closeHint ? 'close' : ''}`} />)
      })
    }
  }
  if (pencil) overlay.push(<polyline key="pencil" points={pencil.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke={drawStyle.stroke === 'none' ? '#24262b' : drawStyle.stroke} strokeWidth={drawStyle.sw} strokeLinecap="round" strokeLinejoin="round" />)
  if (marquee) overlay.push(<rect key="mq" x={marquee.x} y={marquee.y} width={marquee.w} height={marquee.h} className="dz-mq" />)

  // hit layer for thin / unfilled shapes, per top-level item so z-order still decides
  const hitFor = (it: Item): ReactNode => {
    if (it.hidden) return null
    if (it.t === 'group') return it.items!.map(hitFor)
    if (it.t === 'text') { const b = textBox(it); return <rect key={'h' + it.id} data-iid={it.id} x={b.x} y={b.y} width={b.w} height={b.h} className="dz-hitfill" transform={it.rot ? `rotate(${it.rot} ${it.x} ${it.y})` : undefined} /> }
    if (it.t === 'image') { const cx = it.x! + it.w! / 2, cy = it.y! + it.h! / 2; return <rect key={'h' + it.id} data-iid={it.id} x={it.x} y={it.y} width={it.w} height={it.h} className="dz-hitfill" transform={it.rot ? `rotate(${it.rot} ${cx} ${cy})` : undefined} /> }
    if (it.t === 'dim') { const g = dimGeom(it); return <path key={'h' + it.id} data-iid={it.id} d={`M${it.x1} ${it.y1} L${g.a.x} ${g.a.y} L${g.b.x} ${g.b.y} L${it.x2} ${it.y2}`} className="dz-hitline" strokeWidth={hitW} /> }
    const cx = (it.x ?? 0) + (it.w ?? 0) / 2, cy = (it.y ?? 0) + (it.h ?? 0) / 2
    return <path key={'h' + it.id} data-iid={it.id} d={localD(it)} className="dz-hitline" strokeWidth={hitW} transform={it.rot && ROT_TYPES.has(it.t) ? `rotate(${it.rot} ${cx} ${cy})` : undefined} />
  }

  const editingItem = editText ? findItem(scene.items, editText.id) : null
  const cursor = space.current || tool === 'hand' || readOnly ? (drag.current?.k === 'pan' ? 'grabbing' : 'grab') : tool === 'select' ? 'default' : tool === 'direct' ? 'default' : tool === 'text' ? 'text' : 'crosshair'
  const gridOn = scene.showGrid && scene.grid * z >= 5
  const canUndo = past.current.length > 0, canRedo = future.current.length > 0

  /* ---------- panels ---------- */
  const single = selItems.length === 1 ? selItems[0] : null
  const inspector = readOnly ? (
    <div className="dz-sec"><div className="dz-h3">View only</div><p className="muted small">You can look, zoom and export. Ask an owner or admin of this team for edit access to change it.</p></div>
  ) : (
    <>
      {tool === 'direct' && dItem && <PointPanel it={dItem} pts={dsel!.pts} onToggle={() => togglePointType()} onDelete={deletePoints} onClose={toggleClosed} onConvert={convertToPath}
        onPoint={(k, p) => setItems(mapItems(sceneRef.current.items, dItem.id, x => moveAnchors(x, [k], p.x - anchorPos(x, k).x, p.y - anchorPos(x, k).y)))} />}
      {selItems.length > 0 && tool !== 'direct' && selBox && (
        <div className="dz-sec">
          <div className="dz-h3">{single ? itemLabel(single) : `${selItems.length} shapes`}</div>
          <div className="dz-grid4">
            <NumField label="X" testid="dz-x" value={selBox.x} onCommit={v => mapSel(it => translate(it, v - selBox.x, 0))} />
            <NumField label="Y" testid="dz-y" value={selBox.y} onCommit={v => mapSel(it => translate(it, 0, v - selBox.y))} />
            <NumField label="W" testid="dz-w" value={selBox.w} onCommit={v => v > 0 && selBox.w > 0 && mapSel(it => scaleItem(it, v / selBox.w, 1, selBox.x, selBox.y))} />
            <NumField label="H" testid="dz-h" value={selBox.h} onCommit={v => v > 0 && selBox.h > 0 && mapSel(it => scaleItem(it, 1, v / selBox.h, selBox.x, selBox.y))} />
          </div>
          <div className="dz-unitnote muted small">{fmtLen(selBox.w, scene)} × {fmtLen(selBox.h, scene)} at your scale</div>
          <div className="dz-row">
            <NumField label="↻" title="Rotation (degrees)" testid="dz-rot" value={single && ROT_TYPES.has(single.t) ? single.rot || 0 : 0} onCommit={v => { const base = single && ROT_TYPES.has(single.t) ? single.rot || 0 : 0; rotateBy(v - base) }} />
            <button className="dz-ib" title="Rotate −90°" onClick={() => rotateBy(-90)}>⟲</button>
            <button className="dz-ib" title="Rotate +90°" onClick={() => rotateBy(90)}>⟳</button>
            <button className="dz-ib" title="Flip horizontal" onClick={() => flip('h')} data-testid="dz-fliph">⇋</button>
            <button className="dz-ib" title="Flip vertical" onClick={() => flip('v')}>⇵</button>
          </div>
          {single && <ShapeProps it={single} scene={scene} set={(p, k) => setProp(single.id, p, k)} onEditText={() => startTextEdit(single.id, false, sceneRef.current)} />}
        </div>
      )}
      <StylePanel v={styleVal} heading={styleTargets().length ? 'Style' : 'Style for new shapes'} showArrows={styleTargets().some(t => t.t === 'line' || (t.t === 'path' && t.subs!.some(s => !s.closed)))} onChange={applyStyle} />
      {selItems.length > 0 && tool !== 'direct' && (
        <div className="dz-sec">
          <div className="dz-h3">Arrange</div>
          <div className="dz-btns">
            <button onClick={group} disabled={selItems.length < 2} title="Group (Ctrl+G)" data-testid="dz-group">Group</button>
            <button onClick={ungroup} disabled={!selItems.some(i => i.t === 'group')} title="Ungroup (Ctrl+Shift+G)" data-testid="dz-ungroup">Ungroup</button>
            <button onClick={duplicate} title="Duplicate (Ctrl+D)">Duplicate</button>
            <button onClick={del} className="danger" title="Delete">Delete</button>
          </div>
          <div className="dz-btns">
            <button onClick={() => order('top')} title="Bring to front (Shift+])">Front</button>
            <button onClick={() => order('up')} title="Bring forward (])">Forward</button>
            <button onClick={() => order('down')} title="Send backward ([)">Backward</button>
            <button onClick={() => order('bottom')} title="Send to back (Shift+[)">Back</button>
          </div>
          <div className="dz-sub muted small">Align {selItems.length > 1 ? 'to selection' : 'to artboard'}</div>
          <div className="dz-icons">
            {([['l', 'Align left', 'M4 3v14M7 6h9M7 13h6'], ['c', 'Align centers', 'M10 3v14M5 6h10M7 13h6'], ['r', 'Align right', 'M16 3v14M4 6h9M7 13h6'], ['t', 'Align top', 'M3 4h14M6 7v9M13 7v6'], ['m', 'Align middle', 'M3 10h14M6 5v10M13 7v6'], ['b', 'Align bottom', 'M3 16h14M6 4v9M13 7v6']] as const).map(([k, t, d]) => (
              <button key={k} title={t} onClick={() => align(k)}>{I(<path d={d} />)}</button>
            ))}
            <button title="Distribute horizontally" onClick={() => distribute('h')} disabled={selItems.length < 3}>{I(<path d="M3 4v12M17 4v12M8 7v6h4V7z" />)}</button>
            <button title="Distribute vertically" onClick={() => distribute('v')} disabled={selItems.length < 3}>{I(<path d="M4 3h12M4 17h12M7 8h6v4H7z" />)}</button>
          </div>
          {selItems.length > 1 && (
            <>
              <div className="dz-sub muted small">Combine shapes</div>
              <div className="dz-btns">
                <button onClick={() => doBool('union')} data-testid="dz-union">Union</button>
                <button onClick={() => doBool('subtract')} title="Cut the shapes above out of the bottom one">Subtract</button>
                <button onClick={() => doBool('intersect')}>Intersect</button>
              </div>
            </>
          )}
          {selItems.some(i => ['rect', 'ellipse', 'poly', 'line', 'group'].includes(i.t)) && <button className="dz-wide" onClick={convertToPath} data-testid="dz-topath">Convert to path (edit points)</button>}
        </div>
      )}
      {selItems.length === 0 && !(tool === 'direct' && dItem) && <DocPanel scene={scene} setDoc={setDoc} onFitContent={fitToContent} />}
    </>
  )

  const layers = <LayersPanel scene={scene} sel={sel} readOnly={readOnly}
    onSelect={(id, add) => { setToolS(tool === 'direct' ? 'direct' : 'select'); if (tool === 'direct') { setDsel({ id, pts: [] }); setSel([topOf(sceneRef.current.items, id)!.id]) } else { const top = topOf(sceneRef.current.items, id)!.id; setSel(add ? (selRef.current.includes(top) ? selRef.current.filter(x => x !== top) : [...selRef.current, top]) : [top]) } }}
    onProp={(id, p) => { setProp(id, p); if (p.locked || p.hidden) setSel(selRef.current.filter(x => x !== id)) }}
    onReorder={(from, to) => { const items = [...sceneRef.current.items]; const i = items.findIndex(x => x.id === from); const j = items.findIndex(x => x.id === to); if (i < 0 || j < 0 || i === j) return; const [m] = items.splice(i, 1); items.splice(j, 0, m); setItems(items) }} />

  const toolbar = (
    <div className={`dz-tools ${phone ? 'phone' : ''}`} data-testid="dz-tools">
      {TOOLS.filter(t => !readOnly || t.id === 'hand').map(t => (
        <button key={t.id} className={`dz-tool ${tool === t.id ? 'on' : ''}`} title={`${t.label} (${t.key})`} aria-label={t.label} data-testid={'dz-tool-' + t.id} onClick={() => setTool(t.id)}>
          {t.icon}{!phone && <span className="dz-key">{t.key}</span>}
        </button>
      ))}
    </div>
  )

  return (
    <div className={`dz ${phone ? 'phone' : ''}`} data-testid="design-editor" onContextMenu={e => e.preventDefault()}>
      <div className="dz-top">
        <button className="btn p sm" onClick={close} data-testid="dz-done">{readOnly ? 'Close' : '✓ Done'}</button>
        {!phone && <span className="dz-title"><b>{title}</b></span>}
        <input className="dz-cap" value={caption} readOnly={readOnly} placeholder={readOnly ? '' : 'Caption'} data-testid="dz-caption" onChange={e => { setCaption(e.target.value); onCaption?.(e.target.value) }} />
        {readOnly && <span className="ro-pill">View only</span>}
        <span className="sp" />
        {!readOnly && <><button className="dz-ib" title="Undo (Ctrl+Z)" onClick={undo} disabled={!canUndo} data-testid="dz-undo">↶</button><button className="dz-ib" title="Redo (Ctrl+Shift+Z)" onClick={redo} disabled={!canRedo} data-testid="dz-redo">↷</button></>}
        {!phone && (
          <>
            <span className="dz-zoom">
              <button className="dz-ib" onClick={() => zoomAt(0.8)} title="Zoom out">−</button>
              <button className="dz-zv" onClick={() => fit()} title="Fit artboard (Ctrl+0)" data-testid="dz-zoom">{Math.round(z * 100)}%</button>
              <button className="dz-ib" onClick={() => zoomAt(1.25)} title="Zoom in">＋</button>
            </span>
            <span className="dz-exp">
              <button className="btn sm" onClick={() => setExportOpen(o => !o)} data-testid="dz-export">Export ▾</button>
              {exportOpen && (
                <div className="dz-pop" onMouseLeave={() => setExportOpen(false)}>
                  <button onClick={() => doExport('svg')} data-testid="dz-export-svg">Download SVG (vector)</button>
                  <button onClick={() => doExport('png')} data-testid="dz-export-png">Download PNG (2×)</button>
                  {onCopy && <button onClick={() => { setExportOpen(false); onCopy(sceneRef.current, caption) }} data-testid="dz-copyto">Copy to another entry…</button>}
                </div>
              )}
            </span>
          </>
        )}
        {phone && <button className="dz-ib" onClick={() => setPanel('menu')} aria-label="More" data-testid="dz-menu">⋯</button>}
      </div>
      <div className="dz-body">
        {!phone && toolbar}
        <div className="dz-canvas" ref={wrapRef}>
          <svg ref={svgRef} className="dz-svg" width={size.w} height={size.h} style={{ cursor }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} data-testid="dz-svg">
            <defs>
              <pattern id="dzgrid" width={scene.grid} height={scene.grid} patternUnits="userSpaceOnUse"><path d={`M${scene.grid} 0H0V${scene.grid}`} fill="none" stroke="#e4ddcf" strokeWidth={1 / z} /></pattern>
              <filter id="dzshadow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy={4 / z} stdDeviation={10 / z} floodColor="#000" floodOpacity="0.45" /></filter>
            </defs>
            <g transform={`translate(${view.x} ${view.y}) scale(${z})`}>
              <rect x={0} y={0} width={scene.w} height={scene.h} fill={scene.bg || '#f7f3ec'} filter="url(#dzshadow)" data-testid="dz-artboard" />
              {gridOn && <rect x={0} y={0} width={scene.w} height={scene.h} fill="url(#dzgrid)" pointerEvents="none" />}
              <Markers items={scene.items} pre="ed" />
              {scene.items.map(it => (
                <g key={it.id} data-top={it.id} className={it.locked ? 'dz-locked' : ''} style={editingItem && topOf([it], editingItem.id) ? { opacity: 0.25 } : undefined}>
                  <ItemEl it={it} scene={scene} pre="ed" attrs={leaf => ({ 'data-iid': leaf.id })} />
                  {!it.locked && !readOnly && hitFor(it)}
                </g>
              ))}
              <rect x={0} y={0} width={scene.w} height={scene.h} className="dz-board-edge" />
              <g className="dz-overlay">{overlay}</g>
            </g>
          </svg>
          {rotInfo && selBox && <div className="dz-tip" style={{ left: toScreen({ x: selBox.x + selBox.w / 2, y: selBox.y }).x, top: toScreen({ x: 0, y: selBox.y }).y - 60 }}>{rotInfo}</div>}
          {tool === 'direct' && dItem && !['path', 'line', 'dim'].includes(dItem.t) && !readOnly && (
            <div className="dz-chip" data-testid="dz-convert-chip">{itemLabel(dItem)}: points aren’t editable yet <button className="btn p sm" onClick={convertToPath}>Convert to path</button></div>
          )}
          {tool === 'pen' && !penId && !readOnly && <div className="dz-hint">Click to place corner points · press and drag for curves · tap the first point to close · Enter to finish</div>}
          {tool === 'pen' && penId && <div className="dz-hint">Enter or double-click to finish · tap the first point to close <button className="btn sm" onClick={finishPen}>Finish</button></div>}
          {tool === 'direct' && dItem?.t === 'path' && <div className="dz-hint">Drag points and handles · tap the outline to add a point · double-tap a point for smooth / corner</div>}
          {editingItem && (() => {
            const b = textBox(editingItem), p = toScreen({ x: b.x, y: b.y }), fs = (editingItem.size || 16) * z
            return <textarea className="dz-textedit" autoFocus defaultValue={editingItem.text} data-testid="dz-textedit"
              style={{ left: p.x - 4, top: p.y - 4, fontSize: fs, fontWeight: editingItem.weight || 500, color: editingItem.fill && editingItem.fill !== 'none' ? editingItem.fill : '#24262b', minWidth: Math.max(120, (b.w + 30) * z), height: Math.max(fs * 1.6, (textSize({ ...editingItem, text: editingItem.text || ' ' }).h + 10) * z) }}
              onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') endTextEdit((e.target as HTMLTextAreaElement).value); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); endTextEdit((e.target as HTMLTextAreaElement).value) } }}
              onBlur={e => endTextEdit(e.target.value)} placeholder="Type…" />
          })()}
          {phone && (
            <div className="dz-zoomfab">
              <button onClick={() => zoomAt(0.8)}>−</button><button onClick={() => fit()}>{Math.round(z * 100)}%</button><button onClick={() => zoomAt(1.25)}>＋</button>
            </div>
          )}
        </div>
        {!phone && <aside className="dz-side" data-testid="dz-side"><div className="dz-side-sc">{inspector}<div className="dz-sec"><div className="dz-h3">Layers</div>{layers}</div></div></aside>}
      </div>
      {phone && (
        <div className="dz-bottom">
          {toolbar}
          <div className="dz-pbtns">
            {!readOnly && <button onClick={() => setPanel('inspect')} data-testid="dz-open-inspect">Style</button>}
            <button onClick={() => setPanel('layers')} data-testid="dz-open-layers">Layers</button>
          </div>
        </div>
      )}
      {phone && panel === 'inspect' && <Sheet title={selItems.length ? 'Shape' : 'Drawing'} onClose={() => setPanel('')} className="tall dz-sheet" testid="dz-inspect-sheet"><div className="dz-side-sc">{inspector}</div></Sheet>}
      {phone && panel === 'layers' && <Sheet title="Layers" onClose={() => setPanel('')} className="dz-sheet" testid="dz-layers-sheet">{layers}</Sheet>}
      {phone && panel === 'menu' && (
        <Sheet title="Drawing" onClose={() => setPanel('')} className="dz-sheet" testid="dz-menu-sheet">
          <div className="menu-list">
            <button onClick={() => doExport('svg')} data-testid="dz-export-svg"><i>⤓</i>Download SVG (vector)</button>
            <button onClick={() => doExport('png')} data-testid="dz-export-png"><i>⤓</i>Download PNG</button>
            {onCopy && <button onClick={() => { setPanel(''); onCopy(sceneRef.current, caption) }} data-testid="dz-copyto"><i>⎘</i>Copy to another entry…</button>}
            {!readOnly && <button onClick={() => { setPanel(''); setSel([]); setDsel(null); setTimeout(() => setPanel('inspect'), 50) }}><i>▭</i>Artboard, units &amp; grid</button>}
            {!readOnly && <button onClick={() => { setPanel(''); paste() }}><i>⎗</i>Paste</button>}
            <button onClick={() => { setPanel(''); fit() }}><i>⤢</i>Fit artboard</button>
          </div>
        </Sheet>
      )}
    </div>
  )
}

/* ---------------- panels ---------------- */
function NumField({ label, value, onCommit, testid, title, step = 1 }: { label: string; value: number; onCommit: (v: number) => void; testid?: string; title?: string; step?: number }) {
  const fmt = (v: number) => String(Math.round(v * 10) / 10)
  const [txt, setTxt] = useState(fmt(value))
  const [focus, setFocus] = useState(false)
  useEffect(() => { if (!focus) setTxt(fmt(value)) }, [value, focus])
  const done = () => { const v = parseFloat(txt); if (!isNaN(v) && fmt(v) !== fmt(value)) onCommit(v); else setTxt(fmt(value)) }
  return (
    <label className="dz-num" title={title || label}>
      <span>{label}</span>
      <input inputMode="decimal" value={txt} data-testid={testid} onFocus={() => setFocus(true)} onBlur={() => { setFocus(false); done() }} onChange={e => setTxt(e.target.value)}
        onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const v = (parseFloat(txt) || 0) + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1); setTxt(fmt(v)); onCommit(v) } }} />
    </label>
  )
}

function Swatches({ value, onPick, allowNone, testid }: { value: string; onPick: (c: string) => void; allowNone?: boolean; testid?: string }) {
  return (
    <div className="dz-sw" data-testid={testid}>
      {allowNone && <button className={`dz-swb none ${value === 'none' ? 'on' : ''}`} title="None" onClick={() => onPick('none')} />}
      {PALETTE.map(p => <button key={p.c} className={`dz-swb ${value.toLowerCase() === p.c.toLowerCase() ? 'on' : ''}`} style={{ background: p.c }} title={p.n} onClick={() => onPick(p.c)} />)}
      <label className="dz-swb custom" title="Custom color"><input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#24262b'} onChange={e => onPick(e.target.value)} /></label>
    </div>
  )
}

function StylePanel({ v, heading, onChange, showArrows }: { v: DrawStyle & { a0?: boolean; a1?: boolean }; heading: string; onChange: (p: Partial<Item>, key?: string) => void; showArrows: boolean }) {
  return (
    <div className="dz-sec">
      <div className="dz-h3">{heading}</div>
      <div className="dz-sub muted small">Fill</div>
      <Swatches value={v.fill} allowNone onPick={c => onChange({ fill: c }, 'fill')} testid="dz-fill" />
      <div className="dz-sub muted small">Stroke</div>
      <Swatches value={v.stroke} allowNone onPick={c => onChange({ stroke: c }, 'stroke')} testid="dz-stroke" />
      <div className="dz-row">
        <NumField label="Width" testid="dz-sw" value={v.sw} step={0.5} onCommit={n => onChange({ sw: Math.max(0, n) }, 'sw')} />
        <select className="dz-sel" value={v.dash} onChange={e => onChange({ dash: e.target.value })} title="Dash">{DASHES.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}</select>
      </div>
      <div className="dz-row">
        <span className="muted small" style={{ width: 54 }}>Opacity</span>
        <input type="range" min={0.05} max={1} step={0.05} value={v.opacity} onChange={e => onChange({ opacity: Number(e.target.value) }, 'opacity')} className="dz-range" />
        <span className="small dz-val">{Math.round(v.opacity * 100)}%</span>
      </div>
      {showArrows && (
        <div className="dz-row">
          <span className="muted small" style={{ width: 54 }}>Arrows</span>
          <button className={`dz-tg ${v.a0 ? 'on' : ''}`} onClick={() => onChange({ a0: !v.a0 })} title="Arrowhead at start">◂ Start</button>
          <button className={`dz-tg ${v.a1 ? 'on' : ''}`} onClick={() => onChange({ a1: !v.a1 })} title="Arrowhead at end" data-testid="dz-arrow-end">End ▸</button>
        </div>
      )}
    </div>
  )
}

function ShapeProps({ it, scene, set, onEditText }: { it: Item; scene: Scene; set: (p: Partial<Item>, key?: string) => void; onEditText: () => void }) {
  if (it.t === 'rect') return <div className="dz-row"><NumField label="Corner" testid="dz-rx" value={it.rx || 0} onCommit={v => set({ rx: Math.max(0, v) })} /></div>
  if (it.t === 'poly') return (
    <div className="dz-row">
      <NumField label="Sides" testid="dz-sides" value={it.sides || 6} onCommit={v => set({ sides: Math.max(3, Math.min(40, Math.round(v))) })} />
      <button className={`dz-tg ${it.star ? 'on' : ''}`} onClick={() => set({ star: it.star ? 0 : 0.5 })}>★ Star</button>
      {!!it.star && <NumField label="Inner %" value={Math.round((it.star || 0.5) * 100)} onCommit={v => set({ star: Math.max(0.05, Math.min(0.95, v / 100)) })} />}
    </div>
  )
  if (it.t === 'text') return (
    <>
      <div className="dz-row"><NumField label="Size" testid="dz-fs" value={it.size || 16} onCommit={v => set({ size: Math.max(4, v) })} />
        <select className="dz-sel" value={it.weight || 500} onChange={e => set({ weight: Number(e.target.value) })}>{[[400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold'], [800, 'Heavy']].map(([w, l]) => <option key={w} value={w}>{l}</option>)}</select>
      </div>
      <div className="dz-row"><select className="dz-sel" value={it.align || 'start'} onChange={e => set({ align: e.target.value as any })}><option value="start">Align left</option><option value="middle">Center</option><option value="end">Align right</option></select><button className="dz-tg" onClick={onEditText}>Edit text</button></div>
    </>
  )
  if (it.t === 'dim') return (
    <>
      <div className="dz-meas" data-testid="dz-measure">Measures <b>{fmtLen(dist({ x: it.x1!, y: it.y1! }, { x: it.x2!, y: it.y2! }), scene)}</b></div>
      <div className="dz-row"><NumField label="Offset" value={it.off ?? -18} onCommit={v => set({ off: v })} /><NumField label="Text" value={it.size || 11} onCommit={v => set({ size: Math.max(6, v) })} /></div>
      <input className="field dz-field" placeholder={`Label (auto: ${dimLabel({ ...it, label: '' }, scene)})`} value={it.label || ''} onChange={e => set({ label: e.target.value }, 'label')} onKeyDown={e => e.stopPropagation()} />
    </>
  )
  if (it.t === 'image') return (
    <div className="dz-row"><button className={`dz-tg ${it.locked ? 'on' : ''}`} onClick={() => set({ locked: !it.locked })}>{it.locked ? '🔒 Locked' : 'Lock for tracing'}</button></div>
  )
  if (it.t === 'line') return <div className="dz-meas">Length <b>{fmtLen(dist({ x: it.x1!, y: it.y1! }, { x: it.x2!, y: it.y2! }), scene)}</b></div>
  return null
}

function PointPanel({ it, pts, onToggle, onDelete, onClose, onConvert, onPoint }: { it: Item; pts: string[]; onToggle: () => void; onDelete: () => void; onClose: () => void; onConvert: () => void; onPoint: (k: string, p: Pt) => void }) {
  if (it.t !== 'path' && it.t !== 'line' && it.t !== 'dim') return (
    <div className="dz-sec"><div className="dz-h3">{itemLabel(it)}</div><p className="muted small">Convert it to a path to drag its points and curve handles.</p><button className="dz-wide" onClick={onConvert} data-testid="dz-topath2">Convert to path</button></div>
  )
  const k = pts[0]
  const p = k ? (k === 'p1' ? { x: it.x1!, y: it.y1! } : k === 'p2' ? { x: it.x2!, y: it.y2! } : (() => { const [si, i] = k.split(':').map(Number); return it.subs?.[si]?.pts[i] })()) : null
  const smooth = p && 'ix' in p ? ((p as PNode).ix != null || (p as PNode).ox != null) : false
  return (
    <div className="dz-sec" data-testid="dz-points">
      <div className="dz-h3">Points · {itemLabel(it)}</div>
      {p ? (
        <div className="dz-grid4"><NumField label="X" testid="dz-px" value={p.x} onCommit={v => onPoint(k, { x: v, y: p.y })} /><NumField label="Y" testid="dz-py" value={p.y} onCommit={v => onPoint(k, { x: p.x, y: v })} /></div>
      ) : <p className="muted small">{it.t === 'path' ? 'Tap a point to select it (Shift for more). Tap the outline to add one.' : 'Drag either end.'}</p>}
      {it.t === 'path' && (
        <div className="dz-btns">
          <button onClick={onToggle} disabled={!pts.length} data-testid="dz-smooth">{smooth ? 'Make corner' : 'Make smooth'}</button>
          <button onClick={onDelete} disabled={!pts.length} className="danger" data-testid="dz-delpt">Delete point</button>
          <button onClick={onClose}>{it.subs!.some(s => !s.closed) ? 'Close path' : 'Open path'}</button>
        </div>
      )}
    </div>
  )
}

function DocPanel({ scene, setDoc, onFitContent }: { scene: Scene; setDoc: (p: Partial<Scene>, key?: string) => void; onFitContent: () => void }) {
  const preset = ARTBOARDS.find(a => a.w === scene.w && a.h === scene.h)?.id || 'custom'
  return (
    <div className="dz-sec" data-testid="dz-doc">
      <div className="dz-h3">Artboard</div>
      <select className="dz-sel full" value={preset} onChange={e => { const a = ARTBOARDS.find(x => x.id === e.target.value); if (a) setDoc({ w: a.w, h: a.h }) }} data-testid="dz-preset">
        {ARTBOARDS.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
        {preset === 'custom' && <option value="custom">Custom · {Math.round(scene.w)} × {Math.round(scene.h)}</option>}
      </select>
      <div className="dz-grid4">
        <NumField label="W" value={scene.w} onCommit={v => setDoc({ w: Math.max(40, Math.min(4000, v)) })} />
        <NumField label="H" value={scene.h} onCommit={v => setDoc({ h: Math.max(40, Math.min(4000, v)) })} />
      </div>
      <button className="dz-wide" onClick={onFitContent} data-testid="dz-fitcontent">Fit artboard to drawing</button>
      <div className="dz-sub muted small">{Math.round(scene.w)} px wide = {Math.round((scene.w / PAGE_W) * 100)}% of the page width</div>
      <div className="dz-h3" style={{ marginTop: 14 }}>Scale &amp; units</div>
      <div className="dz-row">
        <select className="dz-sel" value={scene.units} onChange={e => { const u = e.target.value as Units; setDoc({ units: u, ppu: PPU_DEFAULT[u], grid: u === 'in' ? 12 : 10 }) }} data-testid="dz-units">
          <option value="in">Inches</option><option value="mm">Millimetres</option><option value="cm">Centimetres</option>
        </select>
        <NumField label={`px / ${scene.units}`} testid="dz-ppu" value={scene.ppu} step={0.5} onCommit={v => setDoc({ ppu: Math.max(0.01, v) })} />
      </div>
      <div className="dz-sub muted small">Artboard = {fmtLen(scene.w, scene)} × {fmtLen(scene.h, scene)}. Dimension lines measure in {scene.units}.</div>
      <div className="dz-h3" style={{ marginTop: 14 }}>Grid &amp; snapping</div>
      <div className="dz-row"><NumField label="Grid px" value={scene.grid} onCommit={v => setDoc({ grid: Math.max(2, v) })} /><span className="muted small">= {fmtLen(scene.grid, scene)}</span></div>
      <label className="dz-check"><input type="checkbox" checked={scene.showGrid} onChange={e => setDoc({ showGrid: e.target.checked })} /> Show grid</label>
      <label className="dz-check"><input type="checkbox" checked={scene.snap} onChange={e => setDoc({ snap: e.target.checked })} data-testid="dz-snap" /> Snap to grid</label>
      <label className="dz-check"><input type="checkbox" checked={scene.psnap} onChange={e => setDoc({ psnap: e.target.checked })} /> Snap to points</label>
      <div className="dz-sub muted small">Hold Alt while dragging to skip snapping.</div>
      <div className="dz-h3" style={{ marginTop: 14 }}>Background</div>
      <div className="seg sm">{[['', 'None'], ['#ffffff', 'White'], ['#f7f3ec', 'Paper']].map(([c, l]) => <button key={l} className={scene.bg === c ? 'on' : ''} onClick={() => setDoc({ bg: c })}>{l}</button>)}</div>
    </div>
  )
}
const PAGE_W = 672

function LayersPanel({ scene, sel, readOnly, onSelect, onProp, onReorder }: { scene: Scene; sel: string[]; readOnly: boolean; onSelect: (id: string, add: boolean) => void; onProp: (id: string, p: Partial<Item>) => void; onReorder: (from: string, to: string) => void }) {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [ren, setRen] = useState<string | null>(null)
  const dragId = useRef<string | null>(null)
  const rows: ReactNode[] = []
  const row = (it: Item, depth: number) => {
    const on = sel.includes(it.id)
    rows.push(
      <div key={it.id} className={`dz-layer ${on ? 'on' : ''} ${it.hidden ? 'hid' : ''}`} style={{ paddingLeft: 6 + depth * 14 }} data-testid="dz-layer"
        draggable={!readOnly && depth === 0 && ren !== it.id} onDragStart={() => { dragId.current = it.id }} onDragOver={e => { if (depth === 0) e.preventDefault() }}
        onDrop={() => { if (dragId.current && depth === 0) onReorder(dragId.current, it.id); dragId.current = null }}
        onClick={e => onSelect(it.id, e.shiftKey)}>
        {it.t === 'group' ? <button className="dz-lx" onClick={e => { e.stopPropagation(); setOpen(o => ({ ...o, [it.id]: !o[it.id] })) }}>{open[it.id] ? '▾' : '▸'}</button> : <span className="dz-lx" />}
        <span className="dz-lt">{({ rect: '▭', ellipse: '◯', poly: '⬡', line: it.a1 ? '↗' : '╱', path: '✒', text: 'T', dim: '↔', image: '▣', group: '❐' } as any)[it.t]}</span>
        {ren === it.id ? (
          <input className="dz-lname-in" autoFocus defaultValue={itemLabel(it)} onClick={e => e.stopPropagation()} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setRen(null) }}
            onBlur={e => { const v = e.target.value.trim(); if (v && v !== itemLabel(it)) onProp(it.id, { name: v }); setRen(null) }} data-testid="dz-rename-input" />
        ) : <span className="dz-lname ell" onDoubleClick={e => { e.stopPropagation(); if (!readOnly) setRen(it.id) }}>{itemLabel(it)}</span>}
        {!readOnly && <>
          <button className="dz-lb" title="Rename" onClick={e => { e.stopPropagation(); setRen(it.id) }} data-testid="dz-rename">✎</button>
          <button className={`dz-lb ${it.hidden ? 'act' : ''}`} title={it.hidden ? 'Show' : 'Hide'} onClick={e => { e.stopPropagation(); onProp(it.id, { hidden: !it.hidden }) }} data-testid="dz-hide">{it.hidden ? '◌' : '◉'}</button>
          <button className={`dz-lb ${it.locked ? 'act' : ''}`} title={it.locked ? 'Unlock' : 'Lock'} onClick={e => { e.stopPropagation(); onProp(it.id, { locked: !it.locked }) }} data-testid="dz-lock">{it.locked ? '🔒' : '🔓'}</button>
        </>}
      </div>,
    )
    if (it.t === 'group' && open[it.id]) [...it.items!].reverse().forEach(c => row(c, depth + 1))
  }
  ;[...scene.items].reverse().forEach(it => row(it, 0))
  return <div className="dz-layers" data-testid="dz-layers">{rows.length ? rows : <div className="muted small" style={{ padding: 8 }}>No shapes yet. Pick a tool and draw.</div>}</div>
}

