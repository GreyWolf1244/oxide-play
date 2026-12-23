import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, uid, type Entry, type Notebook, type Section } from '../db'
import { Topbar } from '../App'
import { PAPERS, paperPx, STAGES, stageOf } from '../lib/meta'
import { useHeroImages } from '../screens/Home'
import { Toggle, ask, toast, confirmBox, useIsPhone } from '../components/ui'
import { useBack } from '../lib/back'
import { isNative, printDocument } from '../lib/native'
import { BUILTIN_PRESETS, DEFAULT_SETTINGS, TOKENS, type PrintScope, type PrintSettings, type HF } from './settings'
import { buildDocument, unitsFor, type Measured, type OutPage } from './layout'
import { PrintPage, UnitView, geoOf, type Geo } from './PrintPage'

const emptyScope = (notebookId: string): PrintScope => ({ notebookId, sectionsOff: [], entriesOff: [], sectionOrder: [], entryOrder: {}, stage: '', author: '', from: '', to: '', pageRange: '' })

function applyOrder<T extends { id: string }>(items: T[], order: string[] | undefined) {
  if (!order?.length) return items
  const pos = new Map(order.map((id, i) => [id, i]))
  return [...items].sort((a, b) => (pos.get(a.id) ?? 1e6 + items.indexOf(a)) - (pos.get(b.id) ?? 1e6 + items.indexOf(b)))
}

/* Hidden layer that measures every unit of every selected entry at print width. */
function Measure({ entries, s, width, onMeasured }: { entries: Entry[]; s: PrintSettings; width: number; onMeasured: (m: Map<string, Measured[]>) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [fontsTick, setFontsTick] = useState(0)
  useEffect(() => { document.fonts?.ready.then(() => setFontsTick(t => t + 1)) }, [])
  const key = entries.map(e => e.id + ':' + e.updatedAt).join('|') + width + s.showComments + fontsTick
  const doMeasure = () => {
    const root = ref.current; if (!root) return
    const m = new Map<string, Measured[]>()
    root.querySelectorAll<HTMLElement>('[data-mentry]').forEach(el => {
      const arr: Measured[] = []
      el.querySelectorAll<HTMLElement>(':scope > .munit').forEach(u => arr.push({ top: u.offsetTop, bottom: u.offsetTop + u.offsetHeight }))
      m.set(el.dataset.mentry!, arr)
    })
    onMeasured(m)
  }
  useLayoutEffect(doMeasure, [key])
  useEffect(() => { const t = setTimeout(doMeasure, 400); return () => clearTimeout(t) }, [key])
  return (
    <div className="measure" ref={ref} aria-hidden>
      {entries.map(e => (
        <div key={e.id} data-mentry={e.id} className={`paper-content mentry code-${s.codeTheme}`} style={{ width }}>
          {unitsFor(e, s).map((u, i) => <div key={i} className="munit"><UnitView u={u} entry={e} s={s} entryNo={0} /></div>)}
        </div>
      ))}
    </div>
  )
}

function sheetGeom(s: PrintSettings, W: number, H: number) {
  if (s.perSheet === 1) return { SW: W, SH: H, f: 1, cols: 1, rows: 1 }
  if (s.perSheet === 2) { const SW = H, SH = W; return { SW, SH, f: Math.min(SW / 2 / W, SH / H), cols: 2, rows: 1 } }
  return { SW: W, SH: H, f: 0.5, cols: 2, rows: 2 }
}

export default function PrintStudio({ notebookId, entryId }: { notebookId?: string; entryId?: string }) {
  const notebooks = useLiveQuery(() => db.notebooks.orderBy('order').toArray(), []) || []
  const userPresets = useLiveQuery(() => db.presets.toArray(), []) || []
  const heroes = useHeroImages() || []
  const [nbId, setNbId] = useState(notebookId || '')
  useEffect(() => {
    if (nbId || !notebooks.length) return
    db.kv.get('lastEntryId').then(async r => { const e = r ? await db.entries.get(r.value) : null; setNbId(e?.notebookId || notebooks[0].id) })
  }, [notebooks, nbId])
  const nb = notebooks.find(n => n.id === nbId)
  const sectionsRaw = useLiveQuery(async () => (nbId ? await db.sections.where('notebookId').equals(nbId).sortBy('order') : [] as Section[]), [nbId]) || []
  const entriesRaw = useLiveQuery(async () => (nbId ? (await db.entries.where('notebookId').equals(nbId).toArray()).filter(e => !e.deleted) : [] as Entry[]), [nbId]) || []

  const [s, setS] = useState<PrintSettings>(DEFAULT_SETTINGS)
  const [preset, setPreset] = useState('Judging copy')
  const [scope, setScope] = useState<PrintScope>(emptyScope(''))
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    (async () => {
      const saved = (await db.kv.get('printSettings'))?.value
      const p = (await db.kv.get('lastPreset'))?.value
      if (saved) setS({ ...DEFAULT_SETTINGS, ...saved })
      if (p) setPreset(p)
      setLoaded(true)
    })()
  }, [])
  useEffect(() => { if (loaded) db.kv.put({ key: 'printSettings', value: s }) }, [s, loaded])
  useEffect(() => {
    if (!nbId) return
    setScope(sc => (sc.notebookId === nbId ? sc : emptyScope(nbId)))
  }, [nbId])
  // "Print this" for one entry: only that entry, no front matter
  const singleDone = useRef(false)
  useEffect(() => {
    if (!entryId || singleDone.current || !entriesRaw.length || !loaded) return
    singleDone.current = true
    setScope({ ...emptyScope(nbId), entriesOff: entriesRaw.filter(e => e.id !== entryId).map(e => e.id) })
    setS(x => ({ ...x, cover: false, toc: false, dividers: false, blankForDuplex: false }))
    setPreset('')
  }, [entryId, entriesRaw, loaded, nbId])

  const up = (c: Partial<PrintSettings>) => { setS(x => ({ ...x, ...c })); setPreset('') }
  const upScope = (c: Partial<PrintScope>) => setScope(x => ({ ...x, ...c }))

  // ordering + filtering
  const sections = applyOrder(sectionsRaw, scope.sectionOrder)
  const entryNos = useMemo(() => {
    const m = new Map<string, number>(); let n = 0
    for (const sec of sectionsRaw) for (const e of entriesRaw.filter(e => e.sectionId === sec.id).sort((a, b) => a.order - b.order)) m.set(e.id, ++n)
    return m
  }, [sectionsRaw, entriesRaw])
  const entriesBySec = (secId: string) => applyOrder(entriesRaw.filter(e => e.sectionId === secId).sort((a, b) => a.order - b.order), scope.entryOrder[secId])
  const passes = (e: Entry) => !scope.entriesOff.includes(e.id) && (!scope.stage || e.stage === scope.stage) && (!scope.author || e.author === scope.author) && (!scope.from || e.date >= scope.from) && (!scope.to || e.date <= scope.to)
  const selectedSections = sections.filter(x => !scope.sectionsOff.includes(x.id))
  const selected: Entry[] = selectedSections.flatMap(x => entriesBySec(x.id).filter(passes))
  const authors = Array.from(new Set(entriesRaw.map(e => e.author))).sort()

  const { w: W, h: H } = paperPx(s.paper, s.orientation)
  const g: Geo = geoOf(s, W, H)
  const [measured, setMeasured] = useState<Map<string, Measured[]>>(new Map())
  const built = useMemo(() => nb ? buildDocument({ nb, sections: selectedSections, entries: selected, entryNos, measured, s, scope, C: g.ch / g.sc }) : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nb, measured, JSON.stringify(s), JSON.stringify(scope), selected.map(e => e.id + e.updatedAt).join(), sectionsRaw])
  const heroUrl = (heroes.find(h => h.id === s.coverImage) || heroes[0])?.url || ''

  const [view, setView] = useState<'grid' | 'spreads' | 'sheets'>('grid')
  const [zoom, setZoom] = useState(26)
  const [sel, setSel] = useState(-1)
  const [printing, setPrinting] = useState(false)
  const phone = useIsPhone()
  const [psOpen, setPsOpen] = useState(false)   // phones: the settings panel is a bottom sheet
  useBack(phone && psOpen, () => setPsOpen(false))
  useEffect(() => { if (phone) setZoom(Math.max(15, Math.min(40, Math.floor((window.innerWidth - 44) / 2 / W * 100)))) }, [phone, W])
  const pages = built?.pages || []
  const sg = sheetGeom(s, W, H)
  const sheetsN = Math.ceil(pages.length / s.perSheet)
  const physical = s.twoSided ? Math.ceil(sheetsN / 2) : sheetsN

  const doPrint = async (pdf: boolean) => {
    if (preset) db.kv.put({ key: 'lastPreset', value: preset })
    setPrinting(true)
    const oldTitle = document.title
    document.title = `${nb?.name || 'Notebook'} – ${preset || 'print'}`
    await new Promise(r => setTimeout(r, 300))
    await document.fonts?.ready
    const imgs = Array.from(document.querySelectorAll('#print-root image')) as SVGImageElement[]
    await Promise.race([Promise.all(imgs.map(i => new Promise(r => { i.addEventListener('load', r, { once: true }); setTimeout(r, 1500) }))), new Promise(r => setTimeout(r, 1600))])
    if (pdf) toast(isNative ? 'Pick “Save as PDF” as the printer, then tap the PDF button.' : 'In the print dialog, choose “Save as PDF” as the destination.')
    // web: the browser's print dialog; Android app: Android's print dialog (prints #print-root, Save as PDF included)
    try { await printDocument(document.title, s.paper, sg.SW > sg.SH) } catch (e: any) { toast('Couldn’t open printing: ' + e.message) }
    document.title = oldTitle
    setPrinting(false)
  }

  // drag reorder in "What prints"
  const [drag, setDrag] = useState<{ kind: 'sec' | 'ent'; id: string; sec?: string } | null>(null)
  const dropSec = (target: string) => {
    if (drag?.kind !== 'sec' || drag.id === target) return
    const ids = sections.map(x => x.id).filter(id => id !== drag.id)
    ids.splice(ids.indexOf(target), 0, drag.id); upScope({ sectionOrder: ids }); setDrag(null)
  }
  const dropEnt = (secId: string, target: string) => {
    if (drag?.kind !== 'ent' || drag.sec !== secId || drag.id === target) return
    const ids = entriesBySec(secId).map(e => e.id).filter(id => id !== drag.id)
    ids.splice(ids.indexOf(target), 0, drag.id); upScope({ entryOrder: { ...scope.entryOrder, [secId]: ids } }); setDrag(null)
  }
  const [open, setOpen] = useState<string[]>([])
  const secPages = (id: string) => built?.sections.find(x => x.section.id === id)?.pages

  const presets = [...BUILTIN_PRESETS.map(p => ({ ...p, builtIn: true, id: p.name })), ...userPresets.map(p => ({ name: p.name, settings: p.settings, builtIn: false, id: p.id }))]
  const applyPreset = (p: { name: string; settings: Partial<PrintSettings> }) => { setS({ ...DEFAULT_SETTINGS, ...p.settings, coverImage: s.coverImage, coverTitle: s.coverTitle, coverSubtitle: s.coverSubtitle }); setPreset(p.name); db.kv.put({ key: 'lastPreset', value: p.name }) }
  const savePreset = async () => {
    const name = await ask('Save preset', '', 'Saves every setting on this panel (not which pages are picked).', 'Save preset')
    if (!name?.trim()) return
    await db.presets.put({ id: uid(), name: name.trim(), settings: s, createdAt: Date.now() }); setPreset(name.trim()); toast('Preset saved')
  }
  const lastFocus = useRef<{ key: 'header' | 'footer'; slot: keyof HF } | null>(null)
  const insertToken = (t: string) => {
    const f = lastFocus.current || { key: 'header', slot: 'left' }
    const cur = s[f.key][f.slot]
    up({ [f.key]: { ...s[f.key], [f.slot]: (cur ? cur + ' ' : '') + t } } as any)
  }

  if (!nb) return <><Topbar /><div className="empty">{notebooks.length ? 'Loading…' : 'Create a notebook first.'}</div></>

  const renderPage = (p: OutPage, i: number, z: number) => (
    <div key={i} className={`pv-cell ${sel === i ? 'sel' : ''}`} onClick={() => setSel(i)}>
      <div className="pv-box" style={{ width: W * z, height: H * z }}>
        <div style={{ transform: `scale(${z})`, transformOrigin: '0 0' }}><PrintPage p={p} s={s} g={g} nb={nb} heroUrl={heroUrl} totalBody={built!.totalBody} /></div>
      </div>
      <span className="pv-l">{labelOf(p)}</span>
    </div>
  )
  const z = zoom / 100
  let previewBody: ReactNode
  if (view === 'grid') previewBody = <div className="pv-grid">{pages.map((p, i) => renderPage(p, i, z))}</div>
  else if (view === 'spreads') {
    const spreads: (number | null)[][] = [[null, 0]]
    for (let i = 1; i < pages.length; i += 2) spreads.push([i, i + 1 < pages.length ? i + 1 : null])
    previewBody = <div className="pv-grid spreads">{spreads.map((sp, k) => (
      <div key={k} className="spread">{sp.map((i, j) => i === null ? <div key={j} className="pv-cell ghost" style={{ width: W * z }} /> : renderPage(pages[i], i, z))}</div>
    ))}</div>
  } else {
    const sheets: OutPage[][] = []
    for (let i = 0; i < pages.length; i += s.perSheet) sheets.push(pages.slice(i, i + s.perSheet))
    previewBody = <div className="pv-grid">{sheets.map((sh, k) => (
      <div key={k} className="pv-cell">
        <div className="pv-box" style={{ width: sg.SW * z, height: sg.SH * z }}><div style={{ transform: `scale(${z})`, transformOrigin: '0 0' }}><Sheet pages={sh} sg={sg} s={s} g={g} nb={nb} heroUrl={heroUrl} total={built!.totalBody} W={W} H={H} /></div></div>
        <span className="pv-l">Sheet {s.twoSided ? `${Math.floor(k / 2) + 1} ${k % 2 ? 'back' : 'front'}` : k + 1}</span>
      </div>
    ))}</div>
  }

  const selP = pages[sel]
  return (
    <>
      <Topbar><span className="muted small hide-m">Printing: {nb.name}</span></Topbar>
      <div className="ps">
        {phone && psOpen && <div className="ps-scrim" onClick={() => setPsOpen(false)} />}
        <div className={`ps-left ${psOpen ? 'open' : ''}`} data-testid="print-settings">
          {phone && <div className="ps-lh"><div className="gx-grab" onClick={() => setPsOpen(false)} /><div className="ps-lh-r"><b>Print settings</b><span className="sp" /><button className="btn sm" onClick={savePreset}>Save preset</button><button className="btn p sm" onClick={() => setPsOpen(false)} data-testid="print-settings-done">Done</button></div></div>}
          <Sec title="Preset">
            <div className="chips">
              {presets.map(p => (
                <span key={p.id} className={`pchip-d ${preset === p.name ? 'on' : ''}`}>
                  <button onClick={() => applyPreset(p)}>{p.name}</button>
                  {!p.builtIn && <button className="x" title="Delete preset" onClick={async () => { if (await confirmBox(`Delete preset “${p.name}”?`)) db.presets.delete(p.id) }}>×</button>}
                </span>
              ))}
              <span className="pchip-d"><button onClick={savePreset}>＋ Save preset</button></span>
            </div>
          </Sec>
          <Sec title="What prints">
            <Row l="Notebook"><select className="sel" value={nbId} onChange={e => setNbId(e.target.value)}>{notebooks.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}</select></Row>
            <Chk on={s.cover} label="Cover page" right="1 pg" onChange={v => up({ cover: v })} />
            <Chk on={s.toc} label="Table of contents" right={`auto · ${pages.filter(p => p.d.kind === 'toc').length || 1} pg`} onChange={v => up({ toc: v })} />
            {sections.map(sec => {
              const es = entriesBySec(sec.id)
              const on = !scope.sectionsOff.includes(sec.id)
              const isOpen = open.includes(sec.id)
              const n = es.filter(passes).length
              return (
                <div key={sec.id} draggable onDragStart={e => { e.stopPropagation(); setDrag({ kind: 'sec', id: sec.id }) }} onDragOver={e => e.preventDefault()} onDrop={() => dropSec(sec.id)}>
                  <div className="chk">
                    <button className={`cb ${on ? 'on' : ''}`} onClick={() => upScope({ sectionsOff: on ? [...scope.sectionsOff, sec.id] : scope.sectionsOff.filter(x => x !== sec.id) })}>{on ? '✓' : ''}</button>
                    <button className="tw" onClick={() => setOpen(o => isOpen ? o.filter(x => x !== sec.id) : [...o, sec.id])}>{isOpen ? '▾' : '▸'}</button>
                    <span className={`cl ${on ? '' : 'off'}`}>{sec.name}{n !== es.length && on ? ` · ${n} of ${es.length}` : ''}</span>
                    <span className="muted small">{on && secPages(sec.id) ? `${secPages(sec.id)} pg` : ''}</span>
                    <span className="grip" title="Drag to reorder">⠿</span>
                  </div>
                  {isOpen && es.map(e => {
                    const eon = !scope.entriesOff.includes(e.id)
                    return (
                      <div key={e.id} className="chk sub" draggable onDragStart={ev => { ev.stopPropagation(); setDrag({ kind: 'ent', id: e.id, sec: sec.id }) }} onDragOver={ev => ev.preventDefault()} onDrop={ev => { ev.stopPropagation(); dropEnt(sec.id, e.id) }}>
                        <button className={`cb ${eon ? 'on' : ''}`} onClick={() => upScope({ entriesOff: eon ? [...scope.entriesOff, e.id] : scope.entriesOff.filter(x => x !== e.id) })}>{eon ? '✓' : ''}</button>
                        <span className={`cl ${eon && passes(e) ? '' : 'off'}`}>{entryNos.get(e.id)}. {e.title}</span>
                        <i className="dotst" style={{ background: stageOf(e.stage).color }} />
                        <span className="grip">⠿</span>
                      </div>
                    )
                  })}
                </div>
              )
            })}
            <Chk on={s.dividers} label="Section dividers" right={`${s.dividers ? selectedSections.filter(x => selected.some(e => e.sectionId === x.id)).length : 0} pg`} onChange={v => up({ dividers: v })} />
            <div className="chips" style={{ marginTop: 8 }}>
              <select className="fchip" value={scope.stage} onChange={e => upScope({ stage: e.target.value as any })}><option value="">Stage: any</option>{STAGES.map(x => <option key={x.id} value={x.id}>Stage: {x.short}</option>)}</select>
              <select className="fchip" value={scope.author} onChange={e => upScope({ author: e.target.value })}><option value="">Author: any</option>{authors.map(a => <option key={a} value={a}>Author: {a}</option>)}</select>
            </div>
            <div className="chips" style={{ marginTop: 6 }}>
              <label className="fchip">From <input type="date" value={scope.from} onChange={e => upScope({ from: e.target.value })} /></label>
              <label className="fchip">To <input type="date" value={scope.to} onChange={e => upScope({ to: e.target.value })} /></label>
            </div>
            <Row l="Page range"><input className="sel w" placeholder="all · e.g. 1-12, 20" value={scope.pageRange} onChange={e => upScope({ pageRange: e.target.value })} /></Row>
          </Sec>
          {s.cover && (
            <Sec title="Cover">
              <div className="covpick">{heroes.map(h => <button key={h.id} className={s.coverImage === h.id ? 'on' : ''} style={{ backgroundImage: `url(${h.url})` }} onClick={() => up({ coverImage: h.id })} aria-label="Cover image" />)}</div>
              <Row l="Title"><input className="sel w" placeholder={nb.robot || nb.name} value={s.coverTitle} onChange={e => up({ coverTitle: e.target.value })} /></Row>
              <Row l="Subtitle"><input className="sel w" placeholder={`${nb.team} · Engineering Notebook`} value={s.coverSubtitle} onChange={e => up({ coverSubtitle: e.target.value })} /></Row>
            </Sec>
          )}
          <Sec title="Paper & layout">
            <Row l="Paper"><select className="sel" value={s.paper} onChange={e => up({ paper: e.target.value as any })}>{Object.entries(PAPERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Row>
            <Row l="Orientation"><select className="sel" value={s.orientation} onChange={e => up({ orientation: e.target.value as any })}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></Row>
            <div className="ps-row"><span>Margins (inches): top, bottom, inner, outer</span></div>
            <div>
              <span className="margins">
                {(['top', 'bottom', 'inner', 'outer'] as const).map(k => <label key={k}>{({ top: 'T', bottom: 'B', inner: 'In', outer: 'Out' })[k]}<input type="number" step={0.05} min={0} max={2} value={s.margins[k]} onChange={e => up({ margins: { ...s.margins, [k]: Number(e.target.value) } })} /></label>)}
              </span>
            </div>
            <Row l="Binding gutter (in)"><input className="sel n" type="number" step={0.05} min={0} max={1} value={s.gutter} onChange={e => up({ gutter: Number(e.target.value) })} /></Row>
            <Row l="Pages per sheet"><select className="sel" value={s.perSheet} onChange={e => up({ perSheet: Number(e.target.value) as any })}><option value={1}>1</option><option value={2}>2</option><option value={4}>4</option></select></Row>
            <Row l="Scale"><select className="sel" value={s.scale} onChange={e => up({ scale: Number(e.target.value) })}>{[80, 85, 90, 95, 100, 105, 110].map(v => <option key={v} value={v}>{v}%</option>)}</select></Row>
            <Row l="Two-sided (mirror margins)"><Toggle on={s.twoSided} onChange={v => up({ twoSided: v })} /></Row>
            {s.twoSided && <Row l="Blank pages so sections start on the right"><Toggle on={s.blankForDuplex} onChange={v => up({ blankForDuplex: v })} /></Row>}
          </Sec>
          <Sec title="How it looks">
            <Row l="Color"><select className="sel" value={s.color} onChange={e => up({ color: e.target.value as any })}><option value="color">Full color</option><option value="gray">Grayscale</option></select></Row>
            <Row l="Images"><select className="sel" value={s.imageQuality} onChange={e => up({ imageQuality: e.target.value as any })}><option value="high">High · original</option><option value="standard">Standard · 1400 px</option><option value="draft">Draft · 500 px</option></select></Row>
            <Row l="Code blocks"><select className="sel" value={s.codeTheme} onChange={e => up({ codeTheme: e.target.value as any })}><option value="light">Full, light theme</option><option value="dark">Full, dark theme</option><option value="mono">Plain, no color</option></select></Row>
            <Row l="Comments & to-dos"><Toggle on={s.showComments} onChange={v => up({ showComments: v })} /></Row>
            <Row l="Watermark"><select className="sel" value={['', 'DRAFT', 'CONFIDENTIAL', 'COPY'].includes(s.watermark) ? s.watermark : 'custom'} onChange={async e => { let v = e.target.value; if (v === 'custom') v = (await ask('Watermark text', s.watermark)) || ''; up({ watermark: v }) }}><option value="">None</option><option value="DRAFT">DRAFT</option><option value="COPY">COPY</option><option value="CONFIDENTIAL">CONFIDENTIAL</option><option value="custom">{['', 'DRAFT', 'CONFIDENTIAL', 'COPY'].includes(s.watermark) ? 'Custom…' : s.watermark}</option></select></Row>
          </Sec>
          <Sec title="Header & footer">
            <div className="hfb">
              {(['header', 'footer'] as const).map(k => (
                <div key={k} className="hfrow">
                  <div className="hfk">{k === 'header' ? 'Header' : 'Footer'}</div>
                  {(['left', 'center', 'right'] as const).map(slot => (
                    <input key={slot} className="sel w" placeholder={slot} value={s[k][slot]} onFocus={() => { lastFocus.current = { key: k, slot } }} onChange={e => up({ [k]: { ...s[k], [slot]: e.target.value } } as any)} />
                  ))}
                </div>
              ))}
              <div className="toks">{TOKENS.map((t, i) => <button key={t} className={`tag tk${i % 5}`} onMouseDown={e => e.preventDefault()} onClick={() => insertToken(t)}>{t}</button>)}</div>
            </div>
            <Row l="Line under header"><Toggle on={s.headerRule} onChange={v => up({ headerRule: v })} /></Row>
            <Row l="Numbering"><select className="sel" value={s.numbering} onChange={e => up({ numbering: e.target.value as any })}><option value="roman-arabic">i, ii… then 1, 2…</option><option value="arabic">1, 2, 3…</option><option value="none">No numbers</option></select></Row>
            <Row l="Start body at"><input className="sel n" type="number" min={1} value={s.startNumber} onChange={e => up({ startNumber: Math.max(1, Number(e.target.value) || 1) })} /></Row>
          </Sec>
        </div>
        <div className="ps-right">
          <div className="pv-top">
            {phone && <button className="btn sm" onClick={() => setPsOpen(true)} data-testid="open-print-settings">⚙ Settings</button>}
            {!phone && <span className="pv-title">Live preview</span>}<span className="muted small hide-m">· updates as you change anything</span>
            <span className="sp" />
            <span className="seg sm">{(['grid', 'spreads', 'sheets'] as const).map(v => <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{v[0].toUpperCase() + v.slice(1)}</button>)}</span>
            <label className="muted small zoom"><span className="hide-m">Zoom </span>{zoom}% <input type="range" min={15} max={80} value={zoom} onChange={e => setZoom(Number(e.target.value))} /></label>
          </div>
          <div className="pv" data-testid="print-preview">{previewBody}</div>
          <div className="ps-bar">
            <div>
              <div className="ps-count" data-testid="print-count">{pages.length} {pages.length === 1 ? 'page' : 'pages'} · {physical} {physical === 1 ? 'sheet' : 'sheets'}{s.twoSided ? ', two-sided' : ''}</div>
              <div className="muted small">{PAPERS[s.paper].label.split(' ')[0]} · {s.color === 'gray' ? 'grayscale' : 'color'}{s.perSheet > 1 ? ` · ${s.perSheet} per sheet` : ''}{selP ? ` · ${labelOf(selP)} selected` : phone ? ' · Settings picks what prints' : ' · drag sections and entries on the left to reorder'}</div>
            </div>
            <span className="sp" />
            <button className="btn hide-m" onClick={savePreset}>Save as preset</button>
            <button className="btn" onClick={() => doPrint(true)}>⬇ Export PDF</button>
            <button className="btn p" onClick={() => doPrint(false)}>⎙ Print…</button>
          </div>
        </div>
      </div>
      <Measure entries={selected} s={s} width={g.cw / g.sc} onMeasured={setMeasured} />
      {printing && built && createPortal(
        <>
          <style>{`@page { size: ${sg.SW / 96}in ${sg.SH / 96}in; margin: 0 }`}</style>
          {Array.from({ length: Math.ceil(pages.length / s.perSheet) }).map((_, k) => (
            <div key={k} className="print-sheet" style={{ width: sg.SW, height: sg.SH }}>
              <Sheet pages={pages.slice(k * s.perSheet, (k + 1) * s.perSheet)} sg={sg} s={s} g={g} nb={nb} heroUrl={heroUrl} total={built.totalBody} W={W} H={H} />
            </div>
          ))}
        </>, document.getElementById('print-root')!)}
    </>
  )
}

function Sheet({ pages, sg, s, g, nb, heroUrl, total, W, H }: { pages: OutPage[]; sg: ReturnType<typeof sheetGeom>; s: PrintSettings; g: Geo; nb: Notebook; heroUrl: string; total: number; W: number; H: number }) {
  if (s.perSheet === 1) return <PrintPage p={pages[0]} s={s} g={g} nb={nb} heroUrl={heroUrl} totalBody={total} />
  const cw = sg.SW / sg.cols, ch = sg.SH / sg.rows
  return (
    <div className="sheet-n" style={{ width: sg.SW, height: sg.SH }}>
      {pages.map((p, i) => (
        <div key={i} style={{ position: 'absolute', left: (i % sg.cols) * cw + (cw - W * sg.f) / 2, top: Math.floor(i / sg.cols) * ch + (ch - H * sg.f) / 2, width: W * sg.f, height: H * sg.f, boxShadow: '0 0 0 0.5px #ccc' }}>
          <div style={{ transform: `scale(${sg.f})`, transformOrigin: '0 0' }}><PrintPage p={p} s={s} g={g} nb={nb} heroUrl={heroUrl} totalBody={total} /></div>
        </div>
      ))}
    </div>
  )
}

function labelOf(p: OutPage) {
  const d = p.d
  if (d.kind === 'cover') return 'Cover'
  if (d.kind === 'toc') return `${p.num ? p.num + ' · ' : ''}Contents`
  if (d.kind === 'divider') return `Divider · ${d.section.name}`
  if (d.kind === 'blank') return 'Blank (duplex)'
  return p.num || `Page ${p.phys}`
}
function Sec({ title, children }: { title: string; children: ReactNode }) { return <div className="ps-sec"><div className="ps-h">{title}</div>{children}</div> }
function Row({ l, children }: { l: string; children: ReactNode }) { return <div className="ps-row"><span>{l}</span>{children}</div> }
function Chk({ on, label, right, onChange }: { on: boolean; label: string; right?: string; onChange: (v: boolean) => void }) {
  return <div className="chk"><button className={`cb ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>{on ? '✓' : ''}</button><span className={`cl ${on ? '' : 'off'}`}>{label}</span><span className="muted small">{right}</span></div>
}
