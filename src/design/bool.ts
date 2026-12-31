/* Basic boolean shape operations (union / subtract / intersect) via polygon-clipping.
   Curves are flattened to fine polygons first, so the result is a path of straight segments. */
import pc, { type MultiPolygon, type Polygon } from 'polygon-clipping'
import { uid } from '../db'
import { flattenSub, leaves, toSubs, type Item, type Sub } from './model'

function geom(it: Item): MultiPolygon {
  const polys: MultiPolygon = []
  for (const l of leaves(it)) {
    if (l.hidden || l.t === 'text' || l.t === 'image' || l.t === 'dim' || l.t === 'line') continue
    const rings: Polygon = toSubs(l).filter(s => s.pts.length > 2).map(s => {
      const pts = flattenSub({ ...s, closed: true }, 24).map(p => [p.x, p.y] as [number, number])
      if (pts.length && (pts[0][0] !== pts[pts.length - 1][0] || pts[0][1] !== pts[pts.length - 1][1])) pts.push(pts[0])
      return pts
    })
    // each subpath as its own polygon, unioned (keeps compound shapes simple)
    for (const r of rings) if (r.length > 3) polys.push([r])
  }
  return polys.length > 1 ? pc.union(polys[0], ...polys.slice(1)) : polys
}

export type BoolOp = 'union' | 'subtract' | 'intersect'
/** items in z-order (bottom first). Subtract removes everything above from the bottom shape. */
export function booleanOp(op: BoolOp, items: Item[]): Item | null {
  const gs = items.map(geom).filter(g => g.length)
  if (gs.length < 2) return null
  const res = op === 'union' ? pc.union(gs[0], ...gs.slice(1)) : op === 'subtract' ? pc.difference(gs[0], ...gs.slice(1)) : pc.intersection(gs[0], ...gs.slice(1))
  const subs: Sub[] = []
  for (const poly of res) for (const ring of poly) {
    const pts = ring.slice(0, -1).map(([x, y]) => ({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 }))
    // drop nearly collinear points to keep the path light
    const keep = pts.filter((p, i) => {
      const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length]
      return Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) > 0.05
    })
    if (keep.length > 2) subs.push({ pts: keep, closed: true })
  }
  const base = leaves(items[0])[0]
  return { id: uid(), t: 'path', name: op === 'union' ? 'Union' : op === 'subtract' ? 'Subtracted' : 'Intersection', fill: base.fill && base.fill !== 'none' ? base.fill : '#B8BEC6', stroke: base.stroke, sw: base.sw, dash: base.dash, opacity: base.opacity, fr: 'evenodd', subs }
}
