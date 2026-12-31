import { useState } from 'react'
import type { Editor } from '@tiptap/react'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import type { Node as PMNode } from '@tiptap/pm/model'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, uid, type Entry, type Notebook } from '../db'
import { STAGES, PAPERS, ago } from '../lib/meta'
import { LANGS } from '../lib/highlight'
import { Toggle, ask, confirmBox, toast } from '../components/ui'
import { bus } from '../lib/bus'
import { DIVISION_SUGGESTIONS, DIVISION_COLORS } from '../blocks/views'

const LABELS: Record<string, string> = {
  paragraph: 'Paragraph', heading: 'Heading', bulletList: 'Bulleted list', orderedList: 'Numbered list', taskList: 'Checklist', table: 'Table', codeBlock: 'Code',
  blockquote: 'Quote', horizontalRule: 'Divider', decisionMatrix: 'Decision matrix', testLog: 'Test log', figure: 'Image', design: 'Design', mathBlock: 'Math', callout: 'Callout',
  columns: 'Two columns', signature: 'Signature lines', pageBreak: 'Page break', division: 'Division',
}

export function currentBlock(editor: Editor): { node: PMNode; pos: number } | null {
  const sel = editor.state.selection
  if (sel instanceof NodeSelection && sel.$from.depth === 0) return { node: sel.node, pos: sel.from }
  const $f = sel.$from
  if ($f.depth < 1) return null
  return { node: $f.node(1), pos: $f.before(1) }
}

export function outlineOf(editor: Editor, entryNo: number) {
  const out: { label: string; pos: number; level: number; color?: string }[] = []
  let fig = 0
  editor.state.doc.forEach((n, pos) => {
    if (n.type.name === 'division') out.push({ label: n.attrs.name || 'Division', pos, level: 0, color: n.attrs.color || '#8B9099' })
    else if (n.type.name === 'heading') out.push({ label: n.textContent || 'Heading', pos, level: n.attrs.level })
    else if (n.type.name === 'design') out.push({ label: `Fig ${entryNo}.${++fig} · ${n.attrs.caption || 'Drawing'}`, pos, level: 3 })
    else if (n.type.name === 'figure') out.push({ label: `Fig ${entryNo}.${++fig}${n.attrs.caption ? ' · ' + n.attrs.caption : ''}`, pos, level: 3 })
    else if (n.type.name === 'decisionMatrix') out.push({ label: n.attrs.title || 'Decision matrix', pos, level: 3 })
    else if (n.type.name === 'testLog') out.push({ label: n.attrs.title || 'Test log', pos, level: 3 })
    else if (n.type.name === 'codeBlock') out.push({ label: 'Code', pos, level: 3 })
    else if (n.type.name === 'signature') out.push({ label: 'Signatures', pos, level: 3 })
    else if (n.type.name === 'paragraph' && n.firstChild?.marks.some(m => m.type.name === 'bold')) out.push({ label: n.firstChild.text!.replace(/[.:]\s*$/, ''), pos, level: 3 })
    else if (n.type.name === 'callout') { const t = n.textContent; const b = t.split(/[.:]/)[0]; out.push({ label: b.length < 30 ? b : 'Callout', pos, level: 3 }) }
    else if (n.type.name === 'columns') n.descendants((c, p) => { if (c.type.name === 'figure' || c.type.name === 'design') out.push({ label: `Fig ${entryNo}.${++fig}`, pos: pos + 1 + p, level: 3 }) })
  })
  return out
}

export function jumpTo(editor: Editor, pos: number) {
  const node = editor.state.doc.nodeAt(pos)
  const tr = editor.state.tr
  if (node && node.isAtom) tr.setSelection(NodeSelection.create(editor.state.doc, pos))
  else tr.setSelection(TextSelection.near(editor.state.doc.resolve(pos + 1)))
  editor.view.dispatch(tr.scrollIntoView())
  editor.view.focus()
  const dom = editor.view.nodeDOM(pos) as HTMLElement | null
  dom?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
}

function Row({ label, children }: { label: string; children: any }) {
  return <div className="irow"><span>{label}</span>{children}</div>
}

export function Inspector({ editor, entry, nb, entryNo, pages, onRestore }: { editor: Editor; entry: Entry; nb: Notebook; entryNo: number; pages: number; onRestore: (doc: any) => void }) {
  const [tab, setTab] = useState<'block' | 'page' | 'history'>('block')
  return (
    <aside className="insp">
      <div className="seg">
        {(['block', 'page', 'history'] as const).map(t => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
      </div>
      <div className="insp-b">
        {tab === 'block' && <BlockTab editor={editor} entryNo={entryNo} />}
        {tab === 'page' && <PageTab editor={editor} entry={entry} nb={nb} pages={pages} entryNo={entryNo} />}
        {tab === 'history' && <HistoryTab entry={entry} editor={editor} onRestore={onRestore} />}
      </div>
    </aside>
  )
}

function BlockTab({ editor, entryNo }: { editor: Editor; entryNo: number }) {
  const cur = currentBlock(editor)
  const outline = outlineOf(editor, entryNo)
  const outlineEl = (
    <div className="isec outline"><div className="ilab">Outline</div>
      {outline.length === 0 && <div className="muted small">Headings, figures and blocks show up here.</div>}
      {outline.map((o, i) => <button key={i} className={`ol l${o.level}`} onClick={() => jumpTo(editor, o.pos)}>{o.level === 0 && <i className="ol-dot" style={{ background: o.color }} />}{o.label}</button>)}
    </div>
  )
  if (!cur) return <><div className="muted small">Click a block on the page to see its options.</div>{outlineEl}</>
  const { node, pos } = cur
  const set = (attrs: any) => editor.chain().command(({ tr }) => { tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs }); return true }).run()
  let figNo = 0
  editor.state.doc.descendants((n, p) => { if ((n.type.name === 'figure' || n.type.name === 'design') && p <= pos) figNo++ })
  const name = node.type.name
  const printable = name !== 'pageBreak'
  const move = (dir: -1 | 1) => {
    const $p = editor.state.doc.resolve(pos)
    const idx = $p.index(0)
    const sib = dir < 0 ? (idx > 0 ? editor.state.doc.child(idx - 1) : null) : (idx < editor.state.doc.childCount - 1 ? editor.state.doc.child(idx + 1) : null)
    if (!sib) return
    const tr = editor.state.tr
    tr.delete(pos, pos + node.nodeSize)
    const target = dir < 0 ? pos - sib.nodeSize : pos + sib.nodeSize
    tr.insert(target, node)
    tr.setSelection(NodeSelection.create(tr.doc, target))
    editor.view.dispatch(tr.scrollIntoView())
  }
  return (
    <>
      <div className="ititle">{LABELS[name] || name}{name === 'figure' || name === 'design' ? ` · Fig ${entryNo}.${figNo}` : ''}{name === 'heading' ? ` ${node.attrs.level}` : ''}</div>
      {name === 'figure' && (
        <>
          <div className="isec"><div className="ilab">Annotate</div>
            <div className="annrow">{[['circle', '◯'], ['rect', '▭'], ['arrow', '↗'], ['text', 'T'], ['pen', '✎'], ['crop', '⌗']].map(([t, i]) => (
              <button key={t} className="ann-b" title={t} onClick={() => bus.emit('annotate', pos, t)}>{i}</button>
            ))}</div>
          </div>
          <div className="isec"><div className="ilab">Size on page</div>
            <div className="slider"><input type="range" min={20} max={100} step={1} value={node.attrs.width} onChange={e => set({ width: Number(e.target.value) })} /><span>{node.attrs.width}%</span></div>
          </div>
          <div className="isec"><div className="ilab">Caption</div>
            <input className="field" value={node.attrs.caption} placeholder={`Fig ${entryNo}.${figNo} · auto-numbered`} onChange={e => set({ caption: e.target.value })} />
          </div>
          <button className="btn sm" onClick={() => bus.emit('replace-image', pos)}>Replace image…</button>
        </>
      )}
      {name === 'design' && (
        <>
          <div className="isec"><button className="btn p sm" onClick={() => bus.emit('design-edit', node.attrs.did)} data-testid="insp-design-edit">✎ {editor.isEditable ? 'Edit drawing' : 'View drawing'}</button></div>
          <div className="isec"><div className="ilab">Size on page</div>
            <div className="slider"><input type="range" min={20} max={100} step={1} value={node.attrs.width} onChange={e => set({ width: Number(e.target.value) })} /><span>{node.attrs.width}%</span></div>
          </div>
          <div className="isec"><div className="ilab">Caption</div>
            <input className="field" value={node.attrs.caption} placeholder={`Fig ${entryNo}.${figNo} · auto-numbered`} onChange={e => set({ caption: e.target.value })} />
          </div>
        </>
      )}
      {name === 'division' && (
        <>
          <div className="isec"><div className="ilab">Name</div>
            <input className="field" value={node.attrs.name} placeholder="e.g. Code" onChange={e => set({ name: e.target.value })} />
            <div className="chips" style={{ marginTop: 8 }}>{DIVISION_SUGGESTIONS.map(n => <button key={n} className={`chip ${node.attrs.name === n ? 'on' : ''}`} onClick={() => set({ name: n })}>{n}</button>)}</div>
          </div>
          <div className="isec"><div className="ilab">Color</div>
            <div className="chips">{DIVISION_COLORS.map(c => <button key={c} className={`swatch ${node.attrs.color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => set({ color: c })} />)}<button className="chip" onClick={() => set({ color: '' })}>None</button></div>
          </div>
          <div className="muted small isec">Everything below this, up to the next division, belongs to it. Quick add on Home can drop notes and photos here.</div>
        </>
      )}
      {name === 'codeBlock' && <div className="isec"><div className="ilab">Language</div><select className="field" value={node.attrs.language || 'python'} onChange={e => set({ language: e.target.value })}>{LANGS.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}</select></div>}
      {name === 'callout' && <div className="isec"><div className="ilab">Style</div><div className="chips">{['result', 'note', 'warning', 'idea'].map(k => <button key={k} className={`chip k-${k} ${node.attrs.kind === k ? 'on' : ''}`} onClick={() => set({ kind: k })}>{k}</button>)}</div></div>}
      {name === 'mathBlock' && <div className="isec"><div className="ilab">LaTeX</div><textarea className="field mono" rows={3} value={node.attrs.latex} onChange={e => set({ latex: e.target.value })} /></div>}
      {name === 'table' && (
        <div className="isec"><div className="ilab">Table</div><div className="chips">
          <button className="chip" onClick={() => editor.chain().focus().addRowAfter().run()}>+ Row</button>
          <button className="chip" onClick={() => editor.chain().focus().addColumnAfter().run()}>+ Column</button>
          <button className="chip" onClick={() => editor.chain().focus().deleteRow().run()}>− Row</button>
          <button className="chip" onClick={() => editor.chain().focus().deleteColumn().run()}>− Column</button>
          <button className="chip" onClick={() => editor.chain().focus().toggleHeaderRow().run()}>Header row</button>
          <button className="chip danger" onClick={() => editor.chain().focus().deleteTable().run()}>Delete table</button>
        </div></div>
      )}
      {(name === 'decisionMatrix' || name === 'testLog') && <div className="muted small isec">Edit cells right on the page. {name === 'testLog' ? 'The chart redraws as you type.' : 'Totals = score × weight, winner is highlighted.'}</div>}
      {printable && (
        <div className="isec"><div className="ilab">Print behavior</div>
          <Row label="Keep with next block"><Toggle on={!!node.attrs.keepWithNext} onChange={v => set({ keepWithNext: v })} label="Keep with next" /></Row>
          <Row label="Start on a new page"><Toggle on={!!node.attrs.breakBefore} onChange={v => set({ breakBefore: v })} label="Force break" /></Row>
          <Row label="Show in print"><Toggle on={!node.attrs.hideInPrint} onChange={v => set({ hideInPrint: !v })} label="Show in print" /></Row>
        </div>
      )}
      <div className="chips" style={{ marginTop: 4 }}>
        <button className="chip" onClick={() => move(-1)}>↑ Move up</button>
        <button className="chip" onClick={() => move(1)}>↓ Move down</button>
        <button className="chip danger" onClick={() => editor.chain().command(({ tr }) => { tr.delete(pos, pos + node.nodeSize); return true }).run()}>Delete</button>
      </div>
      {outlineEl}
    </>
  )
}

function PageTab({ editor, entry, nb, pages, entryNo }: { editor: Editor; entry: Entry; nb: Notebook; pages: number; entryNo: number }) {
  const upd = (c: Partial<Entry>) => db.entries.update(entry.id, { ...c, updatedAt: Date.now() })
  const todos: { text: string; pos: number }[] = []
  editor.state.doc.descendants((n, p) => { if (n.type.name === 'taskItem' && !n.attrs.checked) todos.push({ text: n.textContent || '(empty)', pos: p }) })
  const hasSig = (() => { let f = false; editor.state.doc.forEach(n => { if (n.type.name === 'signature') f = true }); return f })()
  const toggleSig = (on: boolean) => {
    if (on) editor.chain().focus('end').insertContentAt(editor.state.doc.content.size, { type: 'signature', attrs: { leftName: entry.author } }).run()
    else { const tr = editor.state.tr; const del: [number, number][] = []; editor.state.doc.forEach((n, p) => { if (n.type.name === 'signature') del.push([p, p + n.nodeSize]) }); del.reverse().forEach(([a, b]) => tr.delete(a, b)); editor.view.dispatch(tr) }
  }
  const resolveCmt = (id: string, resolved: boolean) => upd({ comments: entry.comments.map(c => (c.id === id ? { ...c, resolved } : c)) })
  const deleteCmt = (id: string) => {
    const tr = editor.state.tr
    editor.state.doc.descendants((n, p) => { n.marks.forEach(m => { if (m.type.name === 'comment' && m.attrs.id === id) tr.removeMark(p, p + n.nodeSize, m) }) })
    editor.view.dispatch(tr)
    upd({ comments: entry.comments.filter(c => c.id !== id) })
  }
  const jumpCmt = (id: string) => { let at = -1; editor.state.doc.descendants((n, p) => { if (at < 0 && n.marks.some(m => m.type.name === 'comment' && m.attrs.id === id)) at = p }); if (at >= 0) { editor.chain().focus().setTextSelection(at).scrollIntoView().run() } }
  return (
    <>
      <div className="ititle">Entry {entryNo}</div>
      <div className="isec"><div className="ilab">Title</div><input className="field" value={entry.title} onChange={e => upd({ title: e.target.value })} /></div>
      <div className="grid2 tight">
        <div><div className="ilab">Date</div><input className="field" type="date" value={entry.date} onChange={e => upd({ date: e.target.value })} /></div>
        <div><div className="ilab">Author</div><input className="field" value={entry.author} onChange={e => upd({ author: e.target.value })} /></div>
      </div>
      <div className="isec"><div className="ilab">Design stage</div><select className="field" value={entry.stage} onChange={e => upd({ stage: e.target.value as any })}>{STAGES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></div>
      <div className="isec"><div className="ilab">Tags (comma separated)</div><input className="field" defaultValue={entry.tags.join(', ')} onBlur={e => upd({ tags: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })} /></div>
      <div className="isec"><Row label="Witness signature lines"><Toggle on={hasSig} onChange={toggleSig} label="Witness lines" /></Row></div>
      <div className="isec"><div className="ilab">Paper ({nb.name})</div>
        <div className="grid2 tight">
          <select className="field" value={nb.paper} onChange={e => db.notebooks.update(nb.id, { paper: e.target.value as any })}>{Object.entries(PAPERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
          <select className="field" value={nb.orientation} onChange={e => db.notebooks.update(nb.id, { orientation: e.target.value as any })}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select>
        </div>
      </div>
      <div className="stats"><div><b>{entry.words}</b><span>words</span></div><div><b>{pages}</b><span>{pages === 1 ? 'page' : 'pages'}</span></div><div><b>{entry.comments.filter(c => !c.resolved).length}</b><span>open comments</span></div></div>
      <button className="btn sm" onClick={async () => {
        const name = await ask('Save as template', entry.title, 'Saves this page’s layout and blocks so you can start new entries from it.', 'Save template')
        if (name?.trim()) { await db.templates.put({ id: uid(), name: name.trim(), stage: entry.stage, description: `Your template from “${entry.title}”`, doc: editor.getJSON(), createdAt: Date.now() }); toast('Template saved') }
      }}>◫ Save as template</button>
      <div className="isec"><div className="ilab">Comments</div>
        {entry.comments.length === 0 && <div className="muted small">Select text and press 💬 to comment.</div>}
        {entry.comments.map(c => (
          <div key={c.id} className={`cmt ${c.resolved ? 'res' : ''}`}>
            <div className="cmt-q" onClick={() => jumpCmt(c.id)}>“{c.quote}”</div>
            <div>{c.text}</div>
            <div className="cmt-a"><span className="muted">{ago(c.at)}</span><button onClick={() => resolveCmt(c.id, !c.resolved)}>{c.resolved ? 'Reopen' : 'Resolve'}</button><button onClick={() => deleteCmt(c.id)}>Delete</button></div>
          </div>
        ))}
      </div>
      <div className="isec"><div className="ilab">Open to-dos</div>
        {todos.length === 0 && <div className="muted small">Checklist items you haven’t ticked show up here.</div>}
        {todos.map((t, i) => <button key={i} className="ol" onClick={() => jumpTo(editor, t.pos)}>☐ {t.text}</button>)}
      </div>
    </>
  )
}

function HistoryTab({ entry, editor, onRestore }: { entry: Entry; editor: Editor; onRestore: (doc: any) => void }) {
  const snaps = useLiveQuery(() => db.snapshots.where('entryId').equals(entry.id).reverse().sortBy('at'), [entry.id]) || []
  return (
    <>
      <div className="ititle">Version history</div>
      <p className="muted small" style={{ marginBottom: 10 }}>Graphite saves a version when you open a page and every 10 minutes while you edit.</p>
      <button className="btn sm" onClick={async () => { await db.snapshots.put({ id: uid(), entryId: entry.id, at: Date.now(), title: entry.title, doc: editor.getJSON(), reason: 'Saved by you' }); toast('Version saved') }}>＋ Save version now</button>
      <div className="snaps">
        {snaps.map(s => (
          <div key={s.id} className="snap">
            <div><div>{new Date(s.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</div><div className="muted small">{s.reason} · {ago(s.at)}</div></div>
            <button className="btn sm" onClick={async () => { if (await confirmBox('Restore this version?', 'The current page is saved as a version first, so you can switch back.', 'Restore', false)) onRestore(s.doc) }}>Restore</button>
          </div>
        ))}
        {snaps.length === 0 && <div className="muted small">No versions yet.</div>}
      </div>
    </>
  )
}
