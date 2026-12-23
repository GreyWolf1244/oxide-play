import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEditor, EditorContent, type Editor } from '@tiptap/react'
import { db, uid, orderedEntries, entryPosition, type Entry, type Notebook } from '../db'
import { Topbar } from '../App'
import { editorExtensions } from '../blocks/nodes'
import { Pagination, type PageGeom } from './pagination'
import { SearchHighlight, searchKey, findMatches } from './search'
import { SlashCommand, SlashMenu } from './slash'
import { Toolbar } from './Toolbar'
import { Tree } from './Tree'
import { Inspector, jumpTo } from './Inspector'
import { takeJump } from '../lib/quickadd'
import { AnnotateModal } from './Annotate'
import { docText, wordCount } from '../render/StaticDoc'
import { paperPx, stageOf, STAGES, fmtLong, ago, PAPERS, NOTEBOOK_COLORS } from '../lib/meta'
import { saveImage } from '../lib/assets'
import { bus } from '../lib/bus'
import { go } from '../lib/router'
import { ask, toast, Modal } from '../components/ui'
import { deleteNotebook } from '../lib/actions'

const GAP = 28, MT = 92, MB = 72, MX = 72

export default function EditorScreen({ notebookId, entryId }: { notebookId?: string; entryId?: string }) {
  const entry = useLiveQuery(async () => (entryId ? (await db.entries.get(entryId)) ?? null : null), [entryId])
  const nbIdResolved = notebookId || entry?.notebookId
  const nb = useLiveQuery(async () => (nbIdResolved ? (await db.notebooks.get(nbIdResolved)) ?? null : null), [nbIdResolved])
  const [nbSettings, setNbSettings] = useState(false)
  useEffect(() => bus.on('nb-settings', () => setNbSettings(true)), [])

  // Notebook route without an entry: open the last-edited entry in it.
  useEffect(() => {
    if (!notebookId || entryId) return
    ;(async () => {
      const list = await orderedEntries(notebookId)
      if (!list.length) return
      const last = (await db.kv.get('lastEntryId'))?.value
      const pick = list.find(e => e.id === last) || [...list].sort((a, b) => b.updatedAt - a.updatedAt)[0]
      history.replaceState(null, '', '#/e/' + pick.id); window.dispatchEvent(new HashChangeEvent('hashchange'))
    })()
  }, [notebookId, entryId])

  if (entryId && entry === undefined) return <><Topbar /><div className="empty">Loading…</div></>
  if (entryId && (!entry || entry.deleted)) return <><Topbar /><div className="empty"><h2>This entry is gone</h2><p className="muted">It may have been deleted.</p><button className="btn" onClick={() => go('')}>Back home</button></div></>
  if (!nb) return <><Topbar /><div className="empty">Loading…</div></>

  return (
    <>
      {entry ? <EntryWorkspace key={entry.id} entry={entry} nb={nb} /> : (
        <>
          <Topbar />
          <div className="edrow">
            <Tree nb={nb} />
            <div className="empty"><h2>{nb.name}</h2><p className="muted">No entries yet. Add a section in the tree, then start your first entry.</p><button className="btn p" onClick={() => bus.emit('new-entry', { notebookId: nb.id })}>＋ New entry</button></div>
          </div>
        </>
      )}
      {nbSettings && <NotebookSettings nb={nb} onClose={() => setNbSettings(false)} />}
    </>
  )
}

function NotebookSettings({ nb, onClose }: { nb: Notebook; onClose: () => void }) {
  const upd = (c: Partial<Notebook>) => db.notebooks.update(nb.id, c)
  return (
    <Modal title="Notebook settings" onClose={onClose} width={480} footer={<><button className="btn danger" style={{ marginRight: 'auto' }} onClick={() => { onClose(); deleteNotebook(nb); go('') }}>Delete notebook</button><button className="btn p" onClick={onClose}>Done</button></>}>
      <label className="lbl">Name</label><input className="field" value={nb.name} onChange={e => upd({ name: e.target.value })} />
      <div className="grid2">
        <div><label className="lbl">Team number</label><input className="field" value={nb.team} onChange={e => upd({ team: e.target.value })} /></div>
        <div><label className="lbl">Robot name</label><input className="field" value={nb.robot} onChange={e => upd({ robot: e.target.value })} /></div>
        <div><label className="lbl">Paper</label><select className="field" value={nb.paper} onChange={e => upd({ paper: e.target.value as any })}>{Object.entries(PAPERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
        <div><label className="lbl">Orientation</label><select className="field" value={nb.orientation} onChange={e => upd({ orientation: e.target.value as any })}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></div>
      </div>
      <label className="lbl">Color</label>
      <div className="chips">{NOTEBOOK_COLORS.map(c => <button key={c} className={`swatch lg ${nb.color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => upd({ color: c })} />)}</div>
    </Modal>
  )
}

function EntryWorkspace({ entry, nb }: { entry: Entry; nb: Notebook }) {
  const sections = useLiveQuery(() => db.sections.where('notebookId').equals(nb.id).toArray(), [nb.id]) || []
  const ordered = useLiveQuery(() => orderedEntries(nb.id), [nb.id]) || []
  const { entryNo, firstPage } = entryPosition(ordered, entry.id)
  const section = sections.find(s => s.id === entry.sectionId)
  const { w: W, h: H } = paperPx(nb.paper, nb.orientation)
  const P = H + GAP, C = H - MT - MB
  const geom = useRef<PageGeom>({ C, P, head: 0 })
  geom.current.C = C; geom.current.P = P
  const [pages, setPages] = useState(Math.max(1, entry.pageCount || 1))
  const [savedAt, setSavedAt] = useState(entry.updatedAt)
  const [, tick] = useState(0)
  const [findOpen, setFindOpen] = useState(false)
  const [annot, setAnnot] = useState<{ pos: number; tool: any } | null>(null)
  const saveTimer = useRef<number>(0)
  const pending = useRef(false)
  const lastSnap = useRef(0)
  const entryRef = useRef(entry); entryRef.current = entry
  const insertRef = useRef<(f: Blob) => void>(() => {})

  const save = useCallback(async (ed: Editor) => {
    pending.current = false
    const doc = ed.getJSON()
    const text = docText(doc)
    const now = Date.now()
    await db.entries.update(entryRef.current.id, { doc, text, words: wordCount(text), updatedAt: now })
    if (now - lastSnap.current > 10 * 60 * 1000) {
      lastSnap.current = now
      await db.snapshots.put({ id: uid(), entryId: entryRef.current.id, at: now, title: entryRef.current.title, doc, reason: 'Auto-save' })
    }
    setSavedAt(now)
  }, [])

  const editor = useEditor({
    extensions: [
      ...editorExtensions(),
      SlashCommand, SearchHighlight,
      Pagination.configure({ geom: () => geom.current, onPages: n => setPages(n) }),
    ],
    content: entry.doc,
    editorProps: {
      attributes: { class: 'pm', spellcheck: 'true', 'data-entry': String(entryNo) },
      handlePaste: (_v, ev) => { const f = Array.from(ev.clipboardData?.files || []).find(f => f.type.startsWith('image/')); if (f) { insertRef.current(f); return true } return false },
      handleDrop: (_v, ev) => { const f = Array.from((ev as DragEvent).dataTransfer?.files || []).find(f => f.type.startsWith('image/')); if (f) { ev.preventDefault(); insertRef.current(f); return true } return false },
    },
    onUpdate: ({ editor }) => {
      pending.current = true
      clearTimeout(saveTimer.current)
      saveTimer.current = window.setTimeout(() => save(editor as Editor), 700)
    },
  }, [entry.id])

  // first open → snapshot of the page as it was
  useEffect(() => {
    db.kv.put({ key: 'lastEntryId', value: entry.id })
    ;(async () => {
      const last = await db.snapshots.where('entryId').equals(entry.id).reverse().sortBy('at')
      if (!last.length || Date.now() - last[0].at > 10 * 60 * 1000) {
        await db.snapshots.put({ id: uid(), entryId: entry.id, at: Date.now(), title: entry.title, doc: entry.doc, reason: 'Opened' })
      }
      lastSnap.current = Date.now()
    })()
    return () => { if (pending.current && editor) save(editor) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.id, editor])

  useEffect(() => { if (editor) (editor.view.dom as HTMLElement).style.setProperty('--eno', `"${entryNo}"`) }, [editor, entryNo])
  // "Open" from a Home quick-add toast: scroll to the block that was added
  useEffect(() => {
    if (!editor) return
    const idx = takeJump(entry.id)
    if (idx == null) return
    const t = setTimeout(() => {
      if (editor.isDestroyed) return
      let pos = 0, i = 0
      editor.state.doc.forEach((n, p) => { if (i++ === idx) pos = p })
      try { jumpTo(editor, pos) } catch { /* ignore */ }
    }, 400)
    return () => clearTimeout(t)
  }, [editor, entry.id])
  useEffect(() => { if (pages !== entry.pageCount) db.entries.update(entry.id, { pageCount: pages }) }, [pages])
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 5000); return () => clearInterval(t) }, [])
  useEffect(() => { (editor?.view as any)?.__gxRepaginate?.() }, [C, P, editor])

  const insertImageFile = async (f: Blob) => {
    if (!editor) return
    const a = await saveImage(f, (f as File).name || 'image')
    const inCol = editor.isActive('column')
    editor.chain().focus().insertContent([{ type: 'figure', attrs: { assetId: a.id, w: a.w, h: a.h, width: inCol ? 100 : 70, caption: '', shapes: [], crop: null } }, { type: 'paragraph' }]).run()
  }
  insertRef.current = insertImageFile
  useEffect(() => bus.on('insert-image', () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'
    inp.onchange = () => { const f = inp.files?.[0]; if (f) insertImageFile(f) }
    inp.click()
  }), [editor])
  useEffect(() => bus.on('replace-image', (pos: number) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'
    inp.onchange = async () => {
      const f = inp.files?.[0]; if (!f || !editor) return
      const a = await saveImage(f, f.name)
      const node = editor.state.doc.nodeAt(pos)
      if (node?.type.name === 'figure') editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, assetId: a.id, w: a.w, h: a.h, shapes: [], crop: null }))
    }
    inp.click()
  }), [editor])
  useEffect(() => bus.on('annotate', (pos: number, tool?: string) => setAnnot({ pos, tool: tool || 'circle' })), [])
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); setFindOpen(true) } }
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  }, [])

  const addComment = async () => {
    if (!editor) return
    const { from, to, empty } = editor.state.selection
    if (empty) return toast('Select some text first, then press 💬')
    const quote = editor.state.doc.textBetween(from, to, ' ').slice(0, 80)
    const text = await ask('Add a comment', '', `On “${quote}”`, 'Comment')
    if (!text?.trim()) return
    const id = uid()
    editor.chain().focus().setTextSelection({ from, to }).setMark('comment', { id }).run()
    await db.entries.update(entry.id, { comments: [...entryRef.current.comments, { id, text: text.trim(), quote, resolved: false, at: Date.now() }] })
  }
  const restore = async (doc: any) => {
    if (!editor) return
    await db.snapshots.put({ id: uid(), entryId: entry.id, at: Date.now(), title: entry.title, doc: editor.getJSON(), reason: 'Before restore' })
    editor.commands.setContent(doc, true)
    toast('Version restored')
  }

  const annotNode = annot && editor ? editor.state.doc.nodeAt(annot.pos) : null

  return (
    <>
      <Topbar>
        <span className="muted small" data-testid="saved">{pending.current ? 'Saving…' : `Saved · ${ago(savedAt)}`}</span>
        <button className="btn" onClick={() => go(`print?nb=${nb.id}&e=${entry.id}`)}>⎙ Print this</button>
        <button className="btn" onClick={() => go('print?nb=' + nb.id)}>Print notebook</button>
      </Topbar>
      <div className="edrow">
        <Tree nb={nb} activeId={entry.id} />
        <div className="edcenter">
          {editor && <Toolbar editor={editor} onFind={() => setFindOpen(true)} onComment={addComment} />}
          {findOpen && editor && <FindBar editor={editor} onClose={() => setFindOpen(false)} />}
          <Canvas W={W} H={H} P={P} pages={pages} geom={geom} editor={editor}
            header={i => ({ left: `${nb.team} · ${nb.robot || nb.name.split('·')[0].trim()} · ${section?.name || ''}`, right: `Entry ${entryNo} · Page ${firstPage + i}` })}
            head={<EntryHead entry={entry} />} />
        </div>
        {editor && <Inspector editor={editor} entry={entry} nb={nb} entryNo={entryNo} pages={pages} onRestore={restore} />}
      </div>
      <SlashMenu />
      {annot && annotNode?.type.name === 'figure' && editor && (
        <AnnotateModal attrs={annotNode.attrs as any} initialTool={annot.tool} onClose={() => setAnnot(null)}
          onSave={a => { const n = editor.state.doc.nodeAt(annot.pos); if (n) editor.view.dispatch(editor.state.tr.setNodeMarkup(annot.pos, undefined, { ...n.attrs, ...a })) }} />
      )}
    </>
  )
}

function EntryHead({ entry }: { entry: Entry }) {
  const st = stageOf(entry.stage)
  const ta = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => { const t = ta.current; if (t) { t.style.height = '0px'; t.style.height = t.scrollHeight + 'px' } }, [entry.title])
  const upd = (c: Partial<Entry>) => db.entries.update(entry.id, { ...c, updatedAt: Date.now() })
  return (
    <div className="ehead">
      <div className="echips">
        <select className="pchip stage" style={{ background: st.paperBg, color: st.paperFg }} value={entry.stage} onChange={e => upd({ stage: e.target.value as any })} title="Design stage">
          {STAGES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <label className="pchip">{fmtLong(entry.date)}<input type="date" value={entry.date} onChange={e => upd({ date: e.target.value })} /></label>
        <span className="pchip">{entry.author}</span>
        {entry.tags.map(t => <span key={t} className="pchip tagc">#{t}</span>)}
      </div>
      <textarea ref={ta} className="etitle" rows={1} value={entry.title} placeholder="Entry title" onChange={e => upd({ title: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} />
    </div>
  )
}

function Canvas({ W, H, P, pages, geom, editor, header, head }: { W: number; H: number; P: number; pages: number; geom: React.MutableRefObject<PageGeom>; editor: Editor | null; header: (i: number) => { left: string; right: string }; head: React.ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const [avail, setAvail] = useState(800)
  const [zoom, setZoom] = useState<'fit' | number>('fit')
  useLayoutEffect(() => {
    const el = wrap.current; if (!el) return
    const ro = new ResizeObserver(() => setAvail(el.clientWidth)); ro.observe(el); return () => ro.disconnect()
  }, [])
  useLayoutEffect(() => {
    const el = headRef.current; if (!el) return
    const ro = new ResizeObserver(() => {
      const hgt = el.offsetHeight
      if (hgt !== geom.current.head) { geom.current.head = hgt; (editor?.view as any)?.__gxRepaginate?.() }
    })
    ro.observe(el); return () => ro.disconnect()
  }, [editor])
  const z = zoom === 'fit' ? Math.min(1.1, Math.max(0.4, (avail - 64) / W)) : zoom
  const stackH = pages * P - (P - H)
  return (
    <div className="canvas-wrap">
    <div className="zoomctl">
        <button onClick={() => setZoom(Math.max(0.4, Math.round((z - 0.1) * 10) / 10))}>−</button>
        <button onClick={() => setZoom('fit')} className={zoom === 'fit' ? 'on' : ''}>{Math.round(z * 100)}%</button>
        <button onClick={() => setZoom(Math.min(2, Math.round((z + 0.1) * 10) / 10))}>＋</button>
      </div>
    <div className="canvas" ref={wrap}>
      <div className="zoomwrap" style={{ width: W * z, height: stackH * z }}>
        <div className="stack" style={{ width: W, height: stackH, transform: `scale(${z})` }}>
          {Array.from({ length: pages }).map((_, i) => {
            const hd = header(i)
            return (
              <div key={i} className="sheet" style={{ top: i * P, height: H }}>
                <div className="sheet-h" style={{ left: MX, right: MX, top: 44 }}><span>{hd.left}</span><span>{hd.right}</span></div>
              </div>
            )
          })}
          <div className="flow paper-content" style={{ top: MT, left: MX, width: W - 2 * MX }}>
            <div ref={headRef}>{head}</div>
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>
    </div>
    </div>
  )
}

function FindBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [r, setR] = useState('')
  const [cur, setCur] = useState(0)
  const matches = useMemo(() => findMatches(editor.state.doc, q), [q, editor.state.doc])
  useEffect(() => { editor.view.dispatch(editor.state.tr.setMeta(searchKey, { term: q, current: matches.length ? cur % matches.length : -1 })) }, [q, cur, matches.length])
  useEffect(() => () => { if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(searchKey, { term: '', current: -1 })) }, [])
  const goTo = (i: number) => {
    if (!matches.length) return
    const n = (i + matches.length) % matches.length
    setCur(n)
    const m = matches[n]
    editor.chain().setTextSelection(m).scrollIntoView().run()
    ;(editor.view.domAtPos(m.from).node as HTMLElement)?.parentElement?.scrollIntoView({ block: 'center' })
  }
  const replaceOne = () => {
    if (!matches.length) return
    const m = matches[cur % matches.length]
    editor.chain().insertContentAt(m, r).run()
  }
  const replaceAll = () => {
    const tr = editor.state.tr
    ;[...matches].reverse().forEach(m => tr.insertText(r, m.from, m.to))
    editor.view.dispatch(tr)
    toast(`Replaced ${matches.length}`)
  }
  return (
    <div className="findbar">
      <input autoFocus className="field" placeholder="Find" value={q} onChange={e => { setQ(e.target.value); setCur(0) }} onKeyDown={e => { if (e.key === 'Enter') goTo(cur + (e.shiftKey ? -1 : 1)); if (e.key === 'Escape') onClose() }} />
      <span className="muted small fcount">{q ? `${matches.length ? (cur % matches.length) + 1 : 0}/${matches.length}` : ''}</span>
      <button className="ib" onClick={() => goTo(cur - 1)}>↑</button><button className="ib" onClick={() => goTo(cur + 1)}>↓</button>
      <input className="field" placeholder="Replace with" value={r} onChange={e => setR(e.target.value)} />
      <button className="btn sm" onClick={replaceOne} disabled={!matches.length}>Replace</button>
      <button className="btn sm" onClick={replaceAll} disabled={!matches.length}>All</button>
      <button className="ib" onClick={onClose}>✕</button>
    </div>
  )
}
