import { useRef, useState } from 'react'
import { Modal, ask } from '../components/ui'
import { ShapesSVG, type FigureAttrs, type Shape } from '../blocks/views'
import { useAssetUrl } from '../lib/assets'

const TOOLS: { id: Shape['t'] | 'crop'; icon: string; label: string }[] = [
  { id: 'circle', icon: '◯', label: 'Circle' }, { id: 'rect', icon: '▭', label: 'Box' }, { id: 'arrow', icon: '↗', label: 'Arrow' },
  { id: 'text', icon: 'T', label: 'Label' }, { id: 'pen', icon: '✎', label: 'Draw' }, { id: 'crop', icon: '⌗', label: 'Crop' },
]
const COLORS = ['#ffcf8a', '#F2A65A', '#ff5d73', '#6FE0C2', '#7DB2FF', '#ffffff', '#1d1f24']

export function AnnotateModal({ attrs, initialTool = 'circle', onSave, onClose }: { attrs: FigureAttrs; initialTool?: Shape['t'] | 'crop'; onSave: (a: Partial<FigureAttrs>) => void; onClose: () => void }) {
  const url = useAssetUrl(attrs.assetId)
  const [shapes, setShapes] = useState<Shape[]>(attrs.shapes || [])
  const [crop, setCrop] = useState(attrs.crop)
  const [tool, setTool] = useState<Shape['t'] | 'crop'>(initialTool)
  const [color, setColor] = useState('#ffcf8a')
  const [sw, setSw] = useState(5)
  const [draft, setDraft] = useState<Shape | null>(null)
  const [cropDraft, setCropDraft] = useState<FigureAttrs['crop']>(null)
  const svg = useRef<SVGSVGElement>(null)
  const W = attrs.w, H = attrs.h
  const scale = Math.max(W, H) / 900
  const pt = (e: React.PointerEvent) => {
    const m = svg.current!.getScreenCTM()!.inverse()
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m)
    return [Math.max(0, Math.min(W, p.x)), Math.max(0, Math.min(H, p.y))]
  }
  const down = async (e: React.PointerEvent) => {
    const [x, y] = pt(e)
    if (tool === 'text') {
      const t = await ask('Label text', '', 'Short label shown on the image.', 'Add')
      if (t) setShapes(s => [...s, { t: 'text', x1: x, y1: y, x2: x, y2: y, text: t, color, sw }])
      return
    }
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    if (tool === 'crop') { setCropDraft({ x, y, w: 0, h: 0 }); return }
    setDraft({ t: tool, x1: x, y1: y, x2: x, y2: y, pts: [[x, y]], color, sw })
  }
  const move = (e: React.PointerEvent) => {
    const [x, y] = pt(e)
    if (cropDraft) setCropDraft(c => c && { ...c, w: x - c.x, h: y - c.y })
    if (draft) setDraft(d => d && { ...d, x2: x, y2: y, pts: d.t === 'pen' ? [...(d.pts || []), [Math.round(x), Math.round(y)]] : d.pts })
  }
  const up = () => {
    if (cropDraft) {
      const c = { x: Math.min(cropDraft.x, cropDraft.x + cropDraft.w), y: Math.min(cropDraft.y, cropDraft.y + cropDraft.h), w: Math.abs(cropDraft.w), h: Math.abs(cropDraft.h) }
      if (c.w > 20 && c.h > 20) setCrop(c)
      setCropDraft(null)
    }
    if (draft) {
      if (Math.abs(draft.x2 - draft.x1) + Math.abs(draft.y2 - draft.y1) > 6 || draft.t === 'pen') setShapes(s => [...s, draft])
      setDraft(null)
    }
  }
  const cr = cropDraft ? { x: Math.min(cropDraft.x, cropDraft.x + cropDraft.w), y: Math.min(cropDraft.y, cropDraft.y + cropDraft.h), w: Math.abs(cropDraft.w), h: Math.abs(cropDraft.h) } : crop
  return (
    <Modal title="Annotate image" onClose={onClose} width={980}
      footer={<><span className="muted small" style={{ marginRight: 'auto' }}>Drag on the image to draw. Crop keeps the drawing aligned.</span><button className="btn" onClick={onClose}>Cancel</button><button className="btn p" onClick={() => { onSave({ shapes, crop }); onClose() }}>Done</button></>}>
      <div className="ann-bar">
        {TOOLS.map(t => <button key={t.id} className={`ann-t ${tool === t.id ? 'on' : ''}`} title={t.label} onClick={() => setTool(t.id)}>{t.icon}<span>{t.label}</span></button>)}
        <span className="vsep" />
        {COLORS.map(c => <button key={c} className={`swatch ${color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />)}
        <span className="vsep" />
        <label className="muted small">Width <input type="range" min={2} max={12} value={sw} onChange={e => setSw(Number(e.target.value))} /></label>
        <span className="sp" />
        <button className="btn sm" disabled={!shapes.length} onClick={() => setShapes(s => s.slice(0, -1))}>↶ Undo</button>
        <button className="btn sm" disabled={!shapes.length} onClick={() => setShapes([])}>Clear</button>
        {crop && <button className="btn sm" onClick={() => setCrop(null)}>Reset crop</button>}
      </div>
      <div className="ann-stage">
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} style={{ aspectRatio: `${W} / ${H}`, cursor: 'crosshair' }} onPointerDown={down} onPointerMove={move} onPointerUp={up}>
          {url && <image href={url} x="0" y="0" width={W} height={H} preserveAspectRatio="none" />}
          <ShapesSVG shapes={draft ? [...shapes, draft] : shapes} scale={scale} />
          {cr && (
            <>
              <path d={`M0 0H${W}V${H}H0Z M${cr.x} ${cr.y}v${cr.h}h${cr.w}v${-cr.h}Z`} fill="rgba(0,0,0,.55)" fillRule="evenodd" />
              <rect x={cr.x} y={cr.y} width={cr.w} height={cr.h} fill="none" stroke="#F2A65A" strokeWidth={2 * scale} strokeDasharray={`${8 * scale} ${6 * scale}`} />
            </>
          )}
        </svg>
      </div>
    </Modal>
  )
}
