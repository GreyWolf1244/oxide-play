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
import { ask, toast, Modal, Sheet, useIsPhone, confirmBox } from '../components/ui'
import { pickImage } from '../lib/native'
import { useBack } from '../lib/back'
import { deleteNotebook } from '../lib/actions'
import { useCloud, canEdit, moveNotebook, setEditing, teamName } from '../lib/cloud'
import { parseHash } from '../lib/router'
import { designNode, type Scene } from '../design/model'
import { EntryPicker } from '../design/EntryPicker'
import { quickAdd, END, setJump } from '../lib/quickadd'
import { openEntry } from '../lib/actions'
import DesignEditor from '../design/DesignEditor'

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
  return <NotebookView nb={nb} entry={entry ?? null} nbSettings={nbSettings} setNbSettings={setNbSettings} />
}

function NotebookView({ nb, entry, nbSettings, setNbSettings }: { nb: Notebook; entry: Entry | null; nbSettings: boolean; setNbSettings: (v: boolean) => void }) {
  const phone = useIsPhone()
  const [tree, setTree] = useState(false)
  return (
    <>
      {entry ? <EntryWorkspace key={entry.id} entry={entry} nb={nb} /> : (
        <>
          <Topbar />
          <div className="edrow">
            <Tree nb={nb} />
            <div className="empty"><h2>{nb.name}</h2><p className="muted">No entries yet. Add a section in the {phone ? 'sections list' : 'tree'}, then start your first entry.</p><button className="btn p" onClick={() => bus.emit('new-entry', { notebookId: nb.id })}>＋ New entry</button>{phone && <button className="btn" onClick={() => setTree(true)}>☰ Sections</button>}</div>
          </div>
          {tree && <Sheet side="left" title="Sections" onClose={() => setTree(false)}><Tree nb={nb} /></Sheet>}
        </>
      )}
      {nbSettings && <NotebookSettings nb={nb} onClose={() => setNbSettings(false)} />}
    </>
  )
}

function StoredIn({ nb }: { nb: Notebook }) {
  const c = useCloud()
  if (!c.user) return null
  const cur = nb.scope !== 'cloud' ? 'local' : nb.teamId || 'personal'
  const writable = c.teams.filter(t => t.role !== 'viewer')
  const opts: { v: string; l: string }[] = []
  if (cur === 'local') opts.push({ v: 'local', l: 'This device only (not synced)' })
  if (cur === 'local' || cur === 'personal') opts.push({ v: 'personal', l: 'My account (personal, synced)' })
  for (const t of writable) opts.push({ v: t.id, l: `Team: ${t.name}${t.number ? ' · ' + t.number : ''}` })
  if (cur !== 'local' && cur !== 'personal' && !opts.find(o => o.v === cur)) opts.push({ v: cur, l: `Team: ${teamName(cur)}` })
  const move = async (v: string) => {
    if (v === cur || v === 'local') return
    const label = v === 'personal' ? 'your account' : teamName(v)
    if (v !== 'personal' && !(await confirmBox(`Move “${nb.name}” to ${label}?`, 'Everyone on that team will be able to see and edit it.', 'Move', false))) return
    await moveNotebook(nb.id, v)
    toast(`“${nb.name}” now syncs to ${label}`)
  }
  return (
    <>
      <label className="lbl">Stored in</label>
      <select className="field" value={cur} onChange={e => move(e.target.value)} disabled={cur !== 'local' && cur !== 'personal' && !canEdit(nb)} data-testid="nb-stored">
        {opts.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
      </select>
      <p className="muted small" style={{ marginTop: 6 }}>{cur === 'local' ? 'Only on this device. Move it to your account to sync it, or to a team to share it.' : cur === 'personal' ? 'Synced to your account on every device you sign in on. Only you can see it.' : 'Shared with the team: every member can open it, and members can edit it.'}</p>
    </>
  )
}

function NotebookSettings({ nb, onClose }: { nb: Notebook; onClose: () => void }) {
  const upd = (c: Partial<Notebook>) => db.notebooks.update(nb.id, c)
  const ro = !canEdit(nb)
  return (
    <Modal title="Notebook settings" onClose={onClose} width={480} footer={<>{!ro && <button className="btn danger" style={{ marginRight: 'auto' }} onClick={async () => { if (nb.scope === 'cloud' && nb.teamId && !(await confirmBox(`Delete “${nb.name}” for the whole team?`, 'Everyone on the team loses it.', 'Delete'))) return; onClose(); deleteNotebook(nb); go('') }}>Delete notebook</button>}<button className="btn p" onClick={onClose}>Done</button></>}>
      <StoredIn nb={nb} />
      <fieldset disabled={ro} className="plain-fs">
      <label className="lbl">Name</label><input className="field" value={nb.name} onChange={e => upd({ name: e.target.value })} />
      <div className="grid2">
        <div><label className="lbl">Team number</label><input className="field" value={nb.team} onChange={e => upd({ team: e.target.value })} /></div>
        <div><label className="lbl">Robot name</label><input className="field" value={nb.robot} onChange={e => upd({ robot: e.target.value })} /></div>
        <div><label className="lbl">Paper</label><select className="field" value={nb.paper} onChange={e => upd({ paper: e.target.value as any })}>{Object.entries(PAPERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
        <div><label className="lbl">Orientation</label><select className="field" value={nb.orientation} onChange={e => upd({ orientation: e.target.value as any })}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></div>
      </div>
      <label className="lbl">Color</label>
      <div className="chips">{NOTEBOOK_COLORS.map(c => <button key={c} className={`swatch lg ${nb.color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => upd({ color: c })} />)}</div>
      </fieldset>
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
  const phone = useIsPhone()
  const [sheet, setSheet] = useState<'' | 'tree' | 'insp' | 'menu'>('')
  const cloudState = useCloud()
  const readOnly = !canEdit(nb)
  const shared = nb.scope === 'cloud' && !!nb.teamId
  const others = (shared && cloudState.presence[entry.id]) || []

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
  useEffect(() => { if (editor && editor.isEditable === readOnly) editor.setEditable(!readOnly) }, [editor, readOnly])
  // teammates see "X is editing" on this entry
  useEffect(() => { if (!shared) return; setEditing(entry.id); return () => setEditing(null) }, [entry.id, shared])
  // someone else's edit arrived through sync
  useEffect(() => bus.on('remote-entry', async (id: string) => {
    if (id !== entry.id || !editor || editor.isDestroyed) return
    const fresh = await db.entries.get(id); if (!fresh || fresh.deleted) return
    if (JSON.stringify(editor.getJSON()) === JSON.stringify(fresh.doc)) return
    if (pending.current) {
      // still typing: keep what's on screen (it saves over theirs) and keep their version in History
      await db.snapshots.put({ id: uid(), entryId: id, at: Date.now(), title: fresh.title, doc: fresh.doc, reason: 'A teammate’s version (you kept typing)' })
      toast('A teammate changed this page while you were typing. Their version is in History.')
      return
    }
    const { from, to } = editor.state.selection
    editor.commands.setContent(fresh.doc, false)
    const max = editor.state.doc.content.size
    try { editor.commands.setTextSelection({ from: Math.min(from, max), to: Math.min(to, max) }) } catch { /* ignore */ }
    setSavedAt(fresh.updatedAt)
  }), [editor, entry.id])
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
  // image blocks: file picker on the web; in the Android app, "Take photo" or "From gallery"
  useEffect(() => bus.on('insert-image', async () => {
    const f = await pickImage(); if (f) insertImageFile(f)
  }), [editor])
  useEffect(() => bus.on('replace-image', async (pos: number) => {
    const f = await pickImage(); if (!f || !editor) return
    const a = await saveImage(f, f.name)
    const node = editor.state.doc.nodeAt(pos)
    if (node?.type.name === 'figure') editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, assetId: a.id, w: a.w, h: a.h, shapes: [], crop: null }))
  }), [editor])
  useEffect(() => bus.on('annotate', (pos: number, tool?: string) => setAnnot({ pos, tool: tool || 'circle' })), [])
  // design blocks: open the full-screen editor (by the block's stable id, so sync / moves can't point it at the wrong block)
  const [design, setDesign] = useState<string | null>(null)
  const [copyDesign, setCopyDesign] = useState<{ scene: Scene; caption: string } | null>(null)
  useEffect(() => bus.on('design-edit', (did: string) => setDesign(did)), [])
  useEffect(() => {
    if (!editor) return
    const did = parseHash().query.get('design')
    if (!did) return
    history.replaceState(null, '', '#/e/' + entry.id)
    const t = setTimeout(() => setDesign(did), 250)
    return () => clearTimeout(t)
  }, [editor, entry.id])
  const findDesign = (did: string) => {
    if (!editor || editor.isDestroyed) return null
    let f: { node: any; pos: number; fig: number } | null = null, fig = 0
    editor.state.doc.descendants((n, pos) => {
      if (f) return false
      if (n.type.name === 'figure' || n.type.name === 'design') fig++
      if (n.type.name === 'design' && n.attrs.did === did) { f = { node: n, pos, fig }; return false }
    })
    return f as { node: any; pos: number; fig: number } | null
  }
  const setDesignAttrs = (did: string, attrs: any) => {
    const f = findDesign(did); if (!f || !editor) return
    editor.view.dispatch(editor.state.tr.setNodeMarkup(f.pos, undefined, { ...f.node.attrs, ...attrs }))
  }
  const openDesign = design ? findDesign(design) : null
  useEffect(() => { if (design && editor && !findDesign(design)) { setDesign(null); toast('That drawing isn’t on this page anymore') } }, [design, editor])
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
      {phone ? (
        <Topbar lead={<button className="ib lg" aria-label="Sections and entries" data-testid="open-tree" onClick={() => setSheet('tree')}>☰</button>}>
          {others.length > 0 && <Presence list={others} />}
          <span className={`savedot ${pending.current ? 'busy' : ''}`} data-testid="saved" title={pending.current ? 'Saving…' : `Saved · ${ago(savedAt)}`} />
          <button className="ib lg" aria-label="Page details" data-testid="open-insp" onClick={() => setSheet('insp')}>ⓘ</button>
          <button className="ib lg" aria-label="More" data-testid="open-menu" onClick={() => setSheet('menu')}>⋯</button>
        </Topbar>
      ) : (
        <Topbar>
          {readOnly && <span className="ro-pill" data-testid="view-only">View only</span>}
          {others.length > 0 && <Presence list={others} />}
          <span className="muted small" data-testid="saved">{pending.current ? 'Saving…' : `Saved · ${ago(savedAt)}`}</span>
          <button className="btn" onClick={() => go(`print?nb=${nb.id}&e=${entry.id}`)}>⎙ Print this</button>
          <button className="btn" onClick={() => go('print?nb=' + nb.id)}>Print notebook</button>
        </Topbar>
      )}
      <div className="edrow">
        {!phone && <Tree nb={nb} activeId={entry.id} />}
        <div className="edcenter">
          {editor && <Toolbar editor={editor} phone={phone} onFind={() => setFindOpen(true)} onComment={addComment} />}
          {findOpen && editor && <FindBar editor={editor} onClose={() => setFindOpen(false)} />}
          <Canvas W={W} H={H} P={P} pages={pages} geom={geom} editor={editor}
            header={i => ({ left: `${nb.team} · ${nb.robot || nb.name.split('·')[0].trim()} · ${section?.name || ''}`, right: `Entry ${entryNo} · Page ${firstPage + i}` })}
            head={<EntryHead entry={entry} readOnly={readOnly} />} phone={phone} />
        </div>
        {editor && !phone && <Inspector editor={editor} entry={entry} nb={nb} entryNo={entryNo} pages={pages} onRestore={restore} />}
      </div>
      {phone && sheet === 'tree' && <Sheet side="left" title="Sections & entries" onClose={() => setSheet('')} testid="tree-sheet"><Tree nb={nb} activeId={entry.id} /></Sheet>}
      {phone && sheet === 'insp' && editor && <Sheet title="Page details" onClose={() => setSheet('')} testid="insp-sheet" className="tall"><Inspector editor={editor} entry={entry} nb={nb} entryNo={entryNo} pages={pages} onRestore={restore} /></Sheet>}
      {phone && sheet === 'menu' && (
        <Sheet title={entry.title || 'Entry'} onClose={() => setSheet('')} testid="entry-menu">
          <div className="menu-list">
            <button onClick={() => { setSheet(''); go(`print?nb=${nb.id}&e=${entry.id}`) }}><i>⎙</i>Print / PDF this entry</button>
            <button onClick={() => { setSheet(''); go('print?nb=' + nb.id) }}><i>▤</i>Print the notebook</button>
            <button onClick={() => { setSheet(''); setFindOpen(true) }}><i>⌕</i>Find &amp; replace</button>
            <button onClick={() => { setSheet(''); bus.emit('search') }}><i>⌕</i>Search everything</button>
            <button onClick={() => { setSheet(''); bus.emit('nb-settings', nb.id) }}><i>⚙</i>Notebook settings</button>
            <div className="muted small" style={{ padding: '8px 12px' }}>{pending.current ? 'Saving…' : `Saved · ${ago(savedAt)}`} · {pages} {pages === 1 ? 'page' : 'pages'}</div>
          </div>
        </Sheet>
      )}
      <SlashMenu />
      {design && openDesign && editor && (
          <DesignEditor key={design} initial={openDesign.node.attrs.scene} caption={openDesign.node.attrs.caption} readOnly={readOnly}
            title={`Fig ${entryNo}.${openDesign.fig} · ${entry.title}`}
            onSave={sc => setDesignAttrs(design, { scene: sc })}
            onCaption={c => setDesignAttrs(design, { caption: c })}
            onCopy={(sc, cap) => setCopyDesign({ scene: sc, caption: cap })}
            onClose={() => setDesign(null)} />
      )}
      {copyDesign && (
        <EntryPicker title="Copy drawing to another entry" ok="Copy here" excludeId={entry.id} allowNew={false} note="A copy goes at the end of that entry’s page. This drawing stays as it is."
          onClose={() => setCopyDesign(null)}
          onPick={async e => {
            setCopyDesign(null)
            const r = await quickAdd(e.id, [designNode(copyDesign.scene, copyDesign.caption)], END)
            await db.kv.put({ key: 'lastEntryId', value: entry.id })
            toast(`Copied to ${e.title}`, { label: 'Open', run: () => { setDesign(null); setJump(e.id, r.index); openEntry(e.id) } })
          }} />
      )}
      {annot && annotNode?.type.name === 'figure' && editor && (
        <AnnotateModal attrs={annotNode.attrs as any} initialTool={annot.tool} onClose={() => setAnnot(null)}
          onSave={a => { const n = editor.state.doc.nodeAt(annot.pos); if (n) editor.view.dispatch(editor.state.tr.setNodeMarkup(annot.pos, undefined, { ...n.attrs, ...a })) }} />
      )}
    </>
  )
}

function Presence({ list }: { list: { uid: string; name: string }[] }) {
  const names = list.map(p => p.name.split(' ')[0] || 'Someone')
  return (
    <span className="presence" data-testid="presence" title={names.join(', ') + ' editing'}>
      {list.slice(0, 3).map(p => <span key={p.uid} className="pres-av">{(p.name || '?')[0].toUpperCase()}</span>)}
      <span className="pres-t">{names.length === 1 ? `${names[0]} is editing` : `${names.length} editing`}</span>
    </span>
  )
}

function EntryHead({ entry, readOnly }: { entry: Entry; readOnly?: boolean }) {
  const st = stageOf(entry.stage)
  const ta = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => { const t = ta.current; if (t) { t.style.height = '0px'; t.style.height = t.scrollHeight + 'px' } }, [entry.title])
  const upd = (c: Partial<Entry>) => { if (!readOnly) db.entries.update(entry.id, { ...c, updatedAt: Date.now() }) }
  return (
    <div className={`ehead ${readOnly ? 'ro' : ''}`}>
      <div className="echips">
        <select className="pchip stage" style={{ background: st.paperBg, color: st.paperFg }} value={entry.stage} onChange={e => upd({ stage: e.target.value as any })} title="Design stage">
          {STAGES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <label className="pchip">{fmtLong(entry.date)}<input type="date" value={entry.date} onChange={e => upd({ date: e.target.value })} /></label>
        <span className="pchip">{entry.author}</span>
        {entry.tags.map(t => <span key={t} className="pchip tagc">#{t}</span>)}
      </div>
      <textarea ref={ta} className="etitle" rows={1} readOnly={readOnly} value={entry.title} placeholder="Entry title" onChange={e => upd({ title: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} />
    </div>
  )
}

function Canvas({ W, H, P, pages, geom, editor, header, head, phone }: { W: number; H: number; P: number; pages: number; geom: React.MutableRefObject<PageGeom>; editor: Editor | null; header: (i: number) => { left: string; right: string }; head: React.ReactNode; phone?: boolean }) {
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
  // fit: the whole paper width on screen (phones: edge to edge with a small gutter)
  const z = zoom === 'fit' ? (phone ? Math.min(1, Math.max(0.3, (avail - 16) / W)) : Math.min(1.1, Math.max(0.4, (avail - 64) / W))) : zoom
  // two-finger pinch on the canvas changes the zoom (phones / touch screens)
  const pinch = useRef<{ d: number; z: number } | null>(null)
  const zRef = useRef(z); zRef.current = z
  useEffect(() => {
    const el = wrap.current; if (!el) return
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    const start = (e: TouchEvent) => { if (e.touches.length === 2) pinch.current = { d: dist(e.touches), z: zRef.current } }
    const move = (e: TouchEvent) => {
      if (!pinch.current || e.touches.length !== 2) return
      e.preventDefault()
      setZoom(Math.round(Math.min(2, Math.max(0.3, pinch.current.z * dist(e.touches) / pinch.current.d)) * 100) / 100)
    }
    const end = (e: TouchEvent) => { if (e.touches.length < 2) pinch.current = null }
    el.addEventListener('touchstart', start, { passive: true }); el.addEventListener('touchmove', move, { passive: false }); el.addEventListener('touchend', end)
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end) }
  }, [])
  const stackH = pages * P - (P - H)
  return (
    <div className="canvas-wrap">
    <div className="zoomctl">
        <button onClick={() => setZoom(Math.max(0.3, Math.round((z - 0.1) * 10) / 10))}>−</button>
        <button onClick={() => setZoom('fit')} className={zoom === 'fit' ? 'on' : ''}>{Math.round(z * 100)}%</button>
        <button onClick={() => setZoom(Math.min(2, Math.round((z + 0.1) * 10) / 10))}>＋</button>
      </div>
    <div className={`canvas ${phone ? 'phone' : ''}`} ref={wrap} data-testid="canvas" data-zoom={z.toFixed(3)}>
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
  useBack(true, onClose)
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
