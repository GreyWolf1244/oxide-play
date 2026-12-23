/* Shared block views. Each view renders both inside the editor (editable) and in
   print / thumbnails (static). Adding a new block type = add a view here, a node in
   nodes.ts, and an entry in registry.ts (e.g. a future SVG vector canvas). */
import { useEffect, useMemo, useRef, useState } from 'react'
import katex from 'katex'
import { useAssetUrl } from '../lib/assets'

/* ---------------- Decision matrix ---------------- */
export interface MatrixAttrs { title: string; criteria: { name: string; weight: number }[]; options: { name: string; scores: number[] }[] }
export function matrixTotals(a: MatrixAttrs) {
  const totals = a.options.map(o => a.criteria.reduce((s, c, i) => s + (Number(o.scores[i]) || 0) * (Number(c.weight) || 0), 0))
  const max = Math.max(...totals, -Infinity)
  return { totals, winner: totals.length ? totals.indexOf(max) : -1 }
}
export function MatrixView({ attrs, editable, onChange }: { attrs: MatrixAttrs; editable?: boolean; onChange?: (a: Partial<MatrixAttrs>) => void }) {
  const { totals, winner } = matrixTotals(attrs)
  const set = (fn: (a: MatrixAttrs) => void) => { const c: MatrixAttrs = JSON.parse(JSON.stringify(attrs)); fn(c); onChange?.(c) }
  const num = (v: string) => (v === '' ? 0 : Math.max(0, Math.min(100, Number(v) || 0)))
  return (
    <div className="gx-matrix">
      <div className="gx-blocktitle">
        {editable ? <input className="gx-inl b" value={attrs.title} onChange={e => set(a => { a.title = e.target.value })} /> : <b>{attrs.title}</b>}
        <span className="gx-sub"> (weights: {attrs.criteria.map(c => `${c.name.toLowerCase()} ×${c.weight}`).join(', ')})</span>
      </div>
      <table>
        <thead>
          <tr>
            <th className="l">Option</th>
            {attrs.criteria.map((c, i) => (
              <th key={i}>
                {editable ? (
                  <div className="gx-crit">
                    <input className="gx-inl c" value={c.name} onChange={e => set(a => { a.criteria[i].name = e.target.value })} />
                    <span className="gx-w">×<input className="gx-inl n" type="number" value={c.weight} onChange={e => set(a => { a.criteria[i].weight = num(e.target.value) })} /></span>
                    {attrs.criteria.length > 1 && <button className="gx-x" title="Remove criterion" onClick={() => set(a => { a.criteria.splice(i, 1); a.options.forEach(o => o.scores.splice(i, 1)) })}>×</button>}
                  </div>
                ) : c.name}
              </th>
            ))}
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          {attrs.options.map((o, r) => (
            <tr key={r} className={r === winner ? 'win' : ''}>
              <td className="l">
                {editable ? (
                  <div className="gx-crit">
                    <input className="gx-inl" value={o.name} onChange={e => set(a => { a.options[r].name = e.target.value })} />
                    {attrs.options.length > 1 && <button className="gx-x" title="Remove option" onClick={() => set(a => { a.options.splice(r, 1) })}>×</button>}
                  </div>
                ) : o.name}
              </td>
              {attrs.criteria.map((_, i) => (
                <td key={i}>{editable ? <input className="gx-inl n" type="number" value={o.scores[i] ?? 0} onChange={e => set(a => { a.options[r].scores[i] = num(e.target.value) })} /> : (o.scores[i] ?? 0)}</td>
              ))}
              <td className="tot">{totals[r]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {editable && (
        <div className="gx-blockbar">
          <button onClick={() => set(a => { a.options.push({ name: `Option ${a.options.length + 1}`, scores: a.criteria.map(() => 5) }) })}>+ Option</button>
          <button onClick={() => set(a => { a.criteria.push({ name: 'Criterion', weight: 1 }); a.options.forEach(o => o.scores.push(5)) })}>+ Criterion</button>
          <span className="gx-sub">Scores 0–10 × weight. Winner highlights automatically.</span>
        </div>
      )}
    </div>
  )
}

/* ---------------- Test log ---------------- */
export interface TestLogAttrs { title: string; metric: string; higherBetter: boolean; trials: number; series: { name: string; values: (number | null)[] }[] }
const SERIES_COLORS = ['#e08a2e', '#7b68e0', '#2fa585', '#3d7fe0', '#d9506d']
export function TestLogView({ attrs, editable, onChange }: { attrs: TestLogAttrs; editable?: boolean; onChange?: (a: Partial<TestLogAttrs>) => void }) {
  const set = (fn: (a: TestLogAttrs) => void) => { const c: TestLogAttrs = JSON.parse(JSON.stringify(attrs)); fn(c); onChange?.(c) }
  const avgs = attrs.series.map(s => { const v = s.values.filter((x): x is number => x !== null && x !== undefined && !isNaN(x as any)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN })
  const valid = avgs.filter(a => !isNaN(a))
  const best = valid.length ? avgs.indexOf(attrs.higherBetter ? Math.max(...valid) : Math.min(...valid)) : -1
  const all = attrs.series.flatMap(s => s.values).filter((x): x is number => typeof x === 'number' && !isNaN(x))
  const vmax = Math.max(1, ...all), vmin = Math.min(0, ...all)
  const W = 520, H = 150, P = { l: 30, r: 10, t: 10, b: 22 }
  const xs = (i: number) => P.l + (attrs.trials <= 1 ? 0 : (i * (W - P.l - P.r)) / (attrs.trials - 1))
  const ys = (v: number) => P.t + (H - P.t - P.b) * (1 - (v - vmin) / (vmax - vmin || 1))
  const ticks = [vmin, (vmin + vmax) / 2, vmax]
  return (
    <div className="gx-testlog">
      <div className="gx-blocktitle">
        {editable ? <input className="gx-inl b" value={attrs.title} onChange={e => set(a => { a.title = e.target.value })} /> : <b>{attrs.title}</b>}
        <span className="gx-sub"> · {editable ? <input className="gx-inl" style={{ width: 150 }} value={attrs.metric} onChange={e => set(a => { a.metric = e.target.value })} /> : attrs.metric} · {attrs.higherBetter ? 'higher is better' : 'lower is better'}</span>
      </div>
      <table>
        <thead>
          <tr>
            <th className="l">Trial</th>
            {attrs.series.map((s, i) => (
              <th key={i}>
                <span className="gx-dot" style={{ background: SERIES_COLORS[i % 5] }} />
                {editable ? <input className="gx-inl c" value={s.name} onChange={e => set(a => { a.series[i].name = e.target.value })} /> : s.name}
                {editable && attrs.series.length > 1 && <button className="gx-x" onClick={() => set(a => { a.series.splice(i, 1) })}>×</button>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: attrs.trials }).map((_, r) => (
            <tr key={r}>
              <td className="l">{r + 1}</td>
              {attrs.series.map((s, i) => (
                <td key={i}>{editable ? <input className="gx-inl n" type="number" value={s.values[r] ?? ''} onChange={e => set(a => { a.series[i].values[r] = e.target.value === '' ? null : Number(e.target.value) })} /> : (s.values[r] ?? '–')}</td>
              ))}
            </tr>
          ))}
          <tr className="avg">
            <td className="l">Average</td>
            {avgs.map((a, i) => <td key={i} className={i === best ? 'best' : ''}>{isNaN(a) ? '–' : Math.round(a * 100) / 100}</td>)}
          </tr>
        </tbody>
      </table>
      <svg className="gx-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        {ticks.map((t, i) => (
          <g key={i}><line x1={P.l} x2={W - P.r} y1={ys(t)} y2={ys(t)} stroke="#d9d2c4" strokeWidth="1" /><text x={P.l - 5} y={ys(t) + 3} textAnchor="end" fontSize="9" fill="#7a7468">{Math.round(t * 10) / 10}</text></g>
        ))}
        {Array.from({ length: attrs.trials }).map((_, i) => <text key={i} x={xs(i)} y={H - 6} textAnchor="middle" fontSize="9" fill="#7a7468">{i + 1}</text>)}
        {attrs.series.map((s, si) => {
          const pts = s.values.map((v, i) => (typeof v === 'number' && !isNaN(v) ? [xs(i), ys(v)] : null)).filter(Boolean) as number[][]
          return (
            <g key={si}>
              <polyline fill="none" stroke={SERIES_COLORS[si % 5]} strokeWidth="2" points={pts.map(p => p.join(',')).join(' ')} />
              {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="2.8" fill={SERIES_COLORS[si % 5]} />)}
            </g>
          )
        })}
      </svg>
      {editable && (
        <div className="gx-blockbar">
          <button onClick={() => set(a => { a.trials++; })}>+ Trial</button>
          {attrs.trials > 1 && <button onClick={() => set(a => { a.trials--; a.series.forEach(s => s.values.splice(a.trials)) })}>− Trial</button>}
          <button onClick={() => set(a => { a.series.push({ name: `Setup ${a.series.length + 1}`, values: [] }) })}>+ Setup</button>
          <button onClick={() => set(a => { a.higherBetter = !a.higherBetter })}>{attrs.higherBetter ? 'Higher is better' : 'Lower is better'}</button>
        </div>
      )}
    </div>
  )
}

/* ---------------- Figure (annotated image) ---------------- */
export type Shape = { t: 'circle' | 'rect' | 'arrow' | 'text' | 'pen'; x1: number; y1: number; x2: number; y2: number; pts?: number[][]; text?: string; color: string; sw: number }
export interface FigureAttrs { assetId: string; w: number; h: number; crop: { x: number; y: number; w: number; h: number } | null; shapes: Shape[]; width: number; caption: string }

export function ShapesSVG({ shapes, scale = 1 }: { shapes: Shape[]; scale?: number }) {
  return (
    <>
      <defs>
        {Array.from(new Set(shapes.filter(s => s.t === 'arrow').map(s => s.color))).map(c => (
          <marker key={c} id={'ah' + c.replace('#', '')} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={c} />
          </marker>
        ))}
      </defs>
      {shapes.map((s, i) => {
        const sw = s.sw * scale
        const x = Math.min(s.x1, s.x2), y = Math.min(s.y1, s.y2), w = Math.abs(s.x2 - s.x1), h = Math.abs(s.y2 - s.y1)
        if (s.t === 'circle') return <ellipse key={i} cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} fill="none" stroke={s.color} strokeWidth={sw} />
        if (s.t === 'rect') return <rect key={i} x={x} y={y} width={w} height={h} rx={sw} fill="none" stroke={s.color} strokeWidth={sw} />
        if (s.t === 'arrow') return <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={s.color} strokeWidth={sw} strokeLinecap="round" markerEnd={`url(#ah${s.color.replace('#', '')})`} />
        if (s.t === 'pen') return <polyline key={i} points={(s.pts || []).map(p => p.join(',')).join(' ')} fill="none" stroke={s.color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
        if (s.t === 'text') {
          const fs = s.sw * 7 * scale
          const tw = (s.text || '').length * fs * 0.56 + fs * 0.8
          return (
            <g key={i}>
              <rect x={s.x1} y={s.y1 - fs * 1.05} width={tw} height={fs * 1.4} rx={fs * 0.25} fill={s.color} />
              <text x={s.x1 + fs * 0.4} y={s.y1} fontSize={fs} fontWeight="700" fontFamily="Inter, sans-serif" fill={s.color === '#ffffff' || s.color === '#ffcf8a' ? '#3a2a10' : '#fff'}>{s.text}</text>
            </g>
          )
        }
        return null
      })}
    </>
  )
}

export function FigureImage({ attrs, maxPx = 0, onDouble }: { attrs: FigureAttrs; maxPx?: number; onDouble?: () => void }) {
  const url = useAssetUrl(attrs.assetId, maxPx)
  const c = attrs.crop || { x: 0, y: 0, w: attrs.w || 100, h: attrs.h || 75 }
  const sc = Math.max(attrs.w, attrs.h) / 900
  return (
    <svg className="gx-figimg" viewBox={`${c.x} ${c.y} ${c.w} ${c.h}`} style={{ aspectRatio: `${c.w} / ${c.h}` }} onDoubleClick={onDouble}>
      {url ? <image href={url} x="0" y="0" width={attrs.w} height={attrs.h} preserveAspectRatio="none" /> : <rect x="0" y="0" width={attrs.w} height={attrs.h} fill="#c9c3b7" />}
      <ShapesSVG shapes={attrs.shapes || []} scale={sc} />
    </svg>
  )
}

/* ---------------- Math ---------------- */
export function MathRender({ latex }: { latex: string }) {
  const html = useMemo(() => {
    try { return katex.renderToString(latex || '\\;', { displayMode: true, throwOnError: false }) } catch (e) { return String(e) }
  }, [latex])
  return <div className="gx-math" dangerouslySetInnerHTML={{ __html: html }} />
}

/* ---------------- Signature ---------------- */
export interface SignatureAttrs { left: string; leftName: string; right: string; rightName: string; showDate: boolean }
export function SignatureView({ attrs, editable, onChange }: { attrs: SignatureAttrs; editable?: boolean; onChange?: (a: Partial<SignatureAttrs>) => void }) {
  const f = (k: keyof SignatureAttrs, ph: string) => editable
    ? <input className="gx-inl" placeholder={ph} value={attrs[k] as string} onChange={e => onChange?.({ [k]: e.target.value })} />
    : <span>{(attrs[k] as string) || '________________'}</span>
  return (
    <div className="gx-sig">
      <div className="gx-sigcol"><div className="gx-sigline" /><div className="gx-siglab">{attrs.left} · {f('leftName', 'Name')}{attrs.showDate && <span className="gx-sigdate">Date ________</span>}</div></div>
      <div className="gx-sigcol"><div className="gx-sigline" /><div className="gx-siglab">{attrs.right} · {f('rightName', '________')}{attrs.showDate && <span className="gx-sigdate">Date ________</span>}</div></div>
    </div>
  )
}

export function useToggle(v = false) { const [s, set] = useState(v); return [s, () => set(x => !x), set] as const }

/* ---------------- Division (labeled section within a page) ---------------- */
export const DIVISION_SUGGESTIONS = ['Code', 'Program', 'Drive', 'Intake', 'Build', 'Testing', 'Strategy', 'Notes']
export const DIVISION_COLORS = ['#F2A65A', '#A99BFF', '#6FE0C2', '#7DB2FF', '#FF8FA6', '#E9D27A', '#C8CCD3']
export interface DivisionAttrs { name: string; color: string }
export function DivisionView({ attrs, editable, onChange, autoFocus }: { attrs: DivisionAttrs; editable?: boolean; onChange?: (a: Partial<DivisionAttrs>) => void; autoFocus?: boolean }) {
  const [pick, setPick] = useState(false)
  const [focus, setFocus] = useState(false)
  const inp = useRef<HTMLInputElement>(null)
  // a freshly inserted division asks for its name (after the editor has taken focus back)
  useEffect(() => { if (!autoFocus) return; const t = setTimeout(() => inp.current?.focus(), 80); return () => clearTimeout(t) }, [autoFocus])
  const col = attrs.color || ''
  return (
    <div className="gx-division" style={{ ['--dc' as any]: col || '#b8b1a4' }}>
      <div className="gx-div-row">
        {editable ? (
          <span className="gx-div-cw">
            <button className={`gx-div-chip ${col ? '' : 'none'}`} title="Color" aria-label="Division color" onMouseDown={e => e.preventDefault()} onClick={() => setPick(p => !p)} />
            {pick && (
              <span className="gx-div-pop" onMouseLeave={() => setPick(false)}>
                {DIVISION_COLORS.map(c => <button key={c} className={`swatch ${col === c ? 'on' : ''}`} style={{ background: c }} onMouseDown={e => e.preventDefault()} onClick={() => { onChange?.({ color: c }); setPick(false) }} />)}
                <button className="gx-div-none" onMouseDown={e => e.preventDefault()} onClick={() => { onChange?.({ color: '' }); setPick(false) }}>None</button>
              </span>
            )}
          </span>
        ) : <span className={`gx-div-chip ${col ? '' : 'none'}`} />}
        {editable ? (
          <input ref={inp} className="gx-inl gx-div-name" value={attrs.name} placeholder="Division name"
            onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
            onChange={e => onChange?.({ name: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
        ) : <span className="gx-div-name">{attrs.name || 'Division'}</span>}
      </div>
      {editable && focus && (
        <div className="gx-div-sugg">
          {DIVISION_SUGGESTIONS.filter(s => s.toLowerCase() !== attrs.name.trim().toLowerCase()).map(s => (
            <button key={s} onMouseDown={e => e.preventDefault()} onClick={() => onChange?.({ name: s })}>{s}</button>
          ))}
        </div>
      )}
    </div>
  )
}
