/* Static SVG renderer for a design scene: used inline on the page, in print, in thumbnails,
   on the Design tab, inside the editor (with overlays on top) and for SVG / PNG export. */
import { createContext, useContext, useId, type ReactNode } from 'react'
import { useAssetUrl } from '../lib/assets'
import { dashArray, dimGeom, dimLabel, localD, textSize, type Item, type Scene } from './model'

/** Export passes images as data URLs so the SVG file stands alone. */
export const ImgOverride = createContext<Record<string, string> | null>(null)

const hex = (c: string) => c.replace(/[^a-zA-Z0-9]/g, '')
const mk = (pre: string, color: string, size: number) => `${pre}-ah-${hex(color)}-${Math.round(size * 10)}`
export const arrowSize = (sw: number) => Math.max(8, sw * 4)

function collectMarkers(items: Item[], set: Map<string, { c: string; s: number }>, pre: string) {
  for (const it of items) {
    if (it.hidden) continue
    if (it.items) collectMarkers(it.items, set, pre)
    if ((it.a0 || it.a1) && it.stroke && it.stroke !== 'none') { const s = arrowSize(it.sw || 1); set.set(mk(pre, it.stroke, s), { c: it.stroke, s }) }
    if (it.t === 'dim') { const c = it.stroke && it.stroke !== 'none' ? it.stroke : '#1E5AA8'; set.set(mk(pre, c, 7), { c, s: 7 }) }
  }
}

function DImage({ it }: { it: Item }) {
  const ov = useContext(ImgOverride)
  const url = useAssetUrl(ov ? null : it.assetId)
  const href = ov ? ov[it.assetId || ''] || '' : url
  const cx = it.x! + it.w! / 2, cy = it.y! + it.h! / 2
  const tf = [it.rot ? `rotate(${it.rot} ${cx} ${cy})` : '', it.fx || it.fy ? `translate(${cx} ${cy}) scale(${it.fx ? -1 : 1} ${it.fy ? -1 : 1}) translate(${-cx} ${-cy})` : ''].join(' ').trim()
  return (
    <g transform={tf || undefined} opacity={it.opacity ?? 1}>
      {href ? <image href={href} x={it.x} y={it.y} width={it.w} height={it.h} preserveAspectRatio="none" /> : <rect x={it.x} y={it.y} width={it.w} height={it.h} fill="#d9d3c7" />}
    </g>
  )
}

export function ItemEl({ it, scene, pre, attrs }: { it: Item; scene: Pick<Scene, 'ppu' | 'units' | 'bg'>; pre: string; attrs?: (it: Item) => any }) {
  if (it.hidden) return null
  const ex = attrs ? attrs(it) : {}
  const stroke = it.stroke && it.stroke !== 'none' ? it.stroke : 'none'
  const sw = it.sw ?? 1
  const common: any = {
    fill: it.fill && it.fill !== 'none' ? it.fill : 'none', stroke, strokeWidth: stroke === 'none' ? 0 : sw,
    strokeDasharray: dashArray(it.dash, sw), strokeLinecap: it.dash === 'dot' ? 'round' : (it.t === 'line' || it.t === 'path') ? 'round' : undefined,
    strokeLinejoin: 'round', opacity: it.opacity ?? 1,
  }
  const ah = stroke !== 'none' ? `url(#${mk(pre, stroke, arrowSize(sw))})` : undefined
  switch (it.t) {
    case 'group': return <g opacity={it.opacity ?? 1} {...ex}>{it.items!.map(c => <ItemEl key={c.id} it={c} scene={scene} pre={pre} attrs={attrs} />)}</g>
    case 'image': return <g {...ex}><DImage it={it} /></g>
    case 'text': {
      const { lines } = textSize(it), size = it.size || 16
      return (
        <text x={it.x} y={it.y} fontSize={size} fontWeight={it.weight || 500} fontFamily="Inter, system-ui, sans-serif" textAnchor={it.align || 'start'}
          fill={common.fill === 'none' ? '#24262b' : common.fill} stroke={stroke} strokeWidth={stroke === 'none' ? 0 : sw} opacity={common.opacity}
          transform={it.rot ? `rotate(${it.rot} ${it.x} ${it.y})` : undefined} style={{ whiteSpace: 'pre' }} {...ex}>
          {lines.map((l, i) => <tspan key={i} x={it.x} dy={i ? size * 1.25 : 0}>{l || ' '}</tspan>)}
        </text>
      )
    }
    case 'dim': {
      const g = dimGeom(it), c = stroke === 'none' ? '#1E5AA8' : stroke, size = it.size || 11
      const id = `url(#${mk(pre, c, 7)})`
      const label = dimLabel(it, scene)
      const tw = label.length * size * 0.58 + 6
      return (
        <g opacity={common.opacity} {...ex}>
          <line x1={g.p1.x} y1={g.p1.y} x2={g.a.x + g.nx * g.ext} y2={g.a.y + g.ny * g.ext} stroke={c} strokeWidth={Math.max(0.5, sw * 0.75)} />
          <line x1={g.p2.x} y1={g.p2.y} x2={g.b.x + g.nx * g.ext} y2={g.b.y + g.ny * g.ext} stroke={c} strokeWidth={Math.max(0.5, sw * 0.75)} />
          <line x1={g.a.x} y1={g.a.y} x2={g.b.x} y2={g.b.y} stroke={c} strokeWidth={sw} markerStart={id} markerEnd={id} />
          <g transform={`translate(${g.mid.x} ${g.mid.y}) rotate(${g.ang})`}>
            <rect x={-tw / 2} y={-size * 0.72} width={tw} height={size * 1.3} rx={2} fill={scene.bg || '#f7f3ec'} opacity={0.92} />
            <text x={0} y={size * 0.36} fontSize={size} fontWeight={600} fontFamily="Inter, system-ui, sans-serif" textAnchor="middle" fill={c} className="d-dimlabel">{label}</text>
          </g>
        </g>
      )
    }
    case 'line': return <path d={localD(it)} {...common} fill="none" markerStart={it.a0 ? ah : undefined} markerEnd={it.a1 ? ah : undefined} {...ex} />
    case 'path': {
      const open = (it.subs || []).some(s => !s.closed)
      return <path d={localD(it)} {...common} fillRule={it.fr} markerStart={open && it.a0 ? ah : undefined} markerEnd={open && it.a1 ? ah : undefined} {...ex} />
    }
    default: {
      const cx = it.x! + it.w! / 2, cy = it.y! + it.h! / 2
      return <path d={localD(it)} {...common} transform={it.rot ? `rotate(${it.rot} ${cx} ${cy})` : undefined} {...ex} />
    }
  }
}

export function Markers({ items, pre }: { items: Item[]; pre: string }) {
  const set = new Map<string, { c: string; s: number }>()
  collectMarkers(items, set, pre)
  return (
    <defs>
      {[...set].map(([id, m]) => (
        <marker key={id} id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth={m.s} markerHeight={m.s} markerUnits="userSpaceOnUse" orient="auto-start-reverse">
          <path d="M0,0.8 L10,5 L0,9.2 z" fill={m.c} />
        </marker>
      ))}
    </defs>
  )
}

/** The drawing as an <svg> scaled to its container (vector all the way into the PDF). */
export function DesignSVG({ scene, pre: pre0 = 'd', className = 'gx-design-svg', children, xmlns }: { scene: Scene; pre?: string; className?: string; children?: ReactNode; xmlns?: boolean }) {
  // marker ids must be unique per rendered copy (print measures and draws the same block twice)
  const pre = pre0 + useId().replace(/[^a-zA-Z0-9]/g, '')
  return (
    <svg className={className} viewBox={`0 0 ${scene.w} ${scene.h}`} width={xmlns ? scene.w : undefined} height={xmlns ? scene.h : undefined}
      xmlns={xmlns ? 'http://www.w3.org/2000/svg' : undefined} style={xmlns ? undefined : { aspectRatio: `${scene.w} / ${scene.h}` }} data-design="1">
      <Markers items={scene.items} pre={pre} />
      {scene.bg && <rect x={0} y={0} width={scene.w} height={scene.h} fill={scene.bg} />}
      {scene.items.map(it => <ItemEl key={it.id} it={it} scene={scene} pre={pre} />)}
      {children}
    </svg>
  )
}
