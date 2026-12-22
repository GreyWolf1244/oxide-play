import type { Notebook } from '../db'
import { StaticNode, figureNumbers, type RenderCtx } from '../render/StaticDoc'
import { stageOf, fmtLong, DPI } from '../lib/meta'
import { fillTokens, type OutPage, type Unit } from './layout'
import type { PrintSettings } from './settings'
import type { Entry } from '../db'

const ctxCache = new WeakMap<Entry, RenderCtx>()
export function ctxFor(e: Entry, s: PrintSettings): RenderCtx {
  let c = ctxCache.get(e)
  const imgMax = s.imageQuality === 'high' ? 0 : s.imageQuality === 'standard' ? 1400 : 500
  if (!c || c.imgMax !== imgMax || c.showComments !== s.showComments) {
    c = { figNos: figureNumbers(e.doc), entryNo: 0, imgMax, showComments: s.showComments }
    ctxCache.set(e, c)
  }
  return c
}

export function UnitView({ u, entry, s, entryNo }: { u: Unit; entry: Entry; s: PrintSettings; entryNo: number }) {
  if (u.kind === 'head') {
    const st = stageOf(entry.stage)
    return (
      <div className="ehead print">
        <div className="echips"><span className="pchip" style={{ background: st.paperBg, color: st.paperFg }}>{st.label}</span><span className="pchip">{fmtLong(entry.date)}</span><span className="pchip">{entry.author}</span></div>
        <h1 className="etitle-s">{entry.title}</h1>
      </div>
    )
  }
  if (u.kind === 'comments') {
    return (
      <div className="pcomments"><div className="pc-h">Comments & to-dos</div>
        {entry.comments.map(c => <div key={c.id} className="pc-r"><b>“{c.quote}”</b> — {c.text}{c.resolved ? ' (resolved)' : ''}</div>)}
      </div>
    )
  }
  const ctx = ctxFor(entry, s); ctx.entryNo = entryNo
  return <StaticNode node={u.node} ctx={ctx} />
}

export interface Geo { W: number; H: number; mt: number; mb: number; inner: number; outer: number; cw: number; ch: number; sc: number }
export function geoOf(s: PrintSettings, W: number, H: number): Geo {
  const mt = s.margins.top * DPI, mb = s.margins.bottom * DPI
  const inner = (s.margins.inner + s.gutter) * DPI, outer = s.margins.outer * DPI
  const sc = s.scale / 100
  return { W, H, mt, mb, inner, outer, cw: W - inner - outer, ch: H - mt - mb, sc }
}

export function PrintPage({ p, s, g, nb, heroUrl, totalBody }: { p: OutPage; s: PrintSettings; g: Geo; nb: Notebook; heroUrl: string; totalBody: number }) {
  const d = p.d
  const left = s.twoSided ? (p.recto ? g.inner : g.outer) : g.inner
  const style = { width: g.W, height: g.H }
  const cls = `ppage ${s.color === 'gray' ? 'gray' : ''} code-${s.codeTheme}`
  if (d.kind === 'cover') {
    return (
      <div className={cls + ' cover'} style={style}>
        {heroUrl && <div className="cv-img" style={{ backgroundImage: `url(${heroUrl})` }} />}
        <div className="cv-shade" />
        <div className="cv-t" style={{ left: g.inner, bottom: g.mb + 20 }}>
          <div className="cv-title">{s.coverTitle || nb.robot || nb.name}</div>
          <div className="cv-sub">{s.coverSubtitle || `${nb.team} · Engineering Notebook · ${nb.name.split('·')[1]?.trim() || ''}`}</div>
        </div>
      </div>
    )
  }
  if (d.kind === 'blank') return <div className={cls} style={style} />
  if (d.kind === 'divider') {
    return (
      <div className={cls + ' divider'} style={style}>
        <div style={{ position: 'absolute', left, right: g.outer, top: '42%' }}>
          <div className="dv-k">Section {d.sectionNo}</div>
          <div className="dv-t">{d.section.name}</div>
          <div className="dv-s">{d.entryCount} {d.entryCount === 1 ? 'entry' : 'entries'} · {d.pageCount} {d.pageCount === 1 ? 'page' : 'pages'}</div>
        </div>
      </div>
    )
  }
  if (d.kind === 'toc') {
    return (
      <div className={cls} style={style}>
        <div className="toc" style={{ position: 'absolute', left, right: s.twoSided ? (p.recto ? g.outer : g.inner) : g.outer, top: g.mt }}>
          {d.first && <div className="toc-h">Contents</div>}
          {d.rows.map((r, i) => <div key={i} className={`toc-r l${r.level}`}><span>{r.label}</span><i /><span>{r.page}</span></div>)}
        </div>
        {p.num && <div className="pfoot c" style={{ bottom: g.mb / 2 - 6, left: 0, right: 0 }}>{p.num}</div>}
      </div>
    )
  }
  // body
  const e = d.entry
  const tk: Record<string, string> = {
    team: nb.team, notebook: nb.name, section: d.section.name, entry: String(d.entryNo), title: e.title, page: p.num, total: String(totalBody),
    date: fmtLong(e.date), author: e.author, today: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
  }
  const right = s.twoSided ? (p.recto ? g.outer : g.inner) : g.outer
  const hf = (x: typeof s.header, top: boolean) => (x.left || x.center || x.right) ? (
    <div className={`phf ${top ? 'h' : 'f'} ${top && s.headerRule ? 'rule' : ''}`} style={top ? { left, right, top: Math.max(10, g.mt - 34) } : { left, right, bottom: Math.max(8, g.mb - 40) }}>
      <span>{fillTokens(x.left, tk)}</span><span className="c">{fillTokens(x.center, tk)}</span><span className="r">{fillTokens(x.right, tk)}</span>
    </div>
  ) : null
  const sc = g.sc * d.fit
  return (
    <div className={cls} style={style}>
      {hf(s.header, true)}
      <div className="pbody" style={{ left, top: g.mt, width: g.cw, height: g.ch }}>
        <div className="paper-content pflow" style={{ width: g.cw / g.sc, transform: `scale(${sc})`, marginTop: 0 }}>
          {d.idx.map(i => <div key={i} className="munit"><UnitView u={d.units[i]} entry={e} s={s} entryNo={d.entryNo} /></div>)}
        </div>
      </div>
      {hf(s.footer, false)}
      {s.watermark && <div className="wm">{s.watermark}</div>}
    </div>
  )
}
