/* Home → Quick add: drop a note or a photo onto today's page (or the last one used),
   under one of its divisions. */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Entry, Notebook, Section } from '../db'
import { saveImage } from '../lib/assets'
import { bus } from '../lib/bus'
import { openEntry } from '../lib/actions'
import { todayISO, fmtDate } from '../lib/meta'
import { toast } from '../components/ui'
import { isNative, pickImage } from '../lib/native'
import { useBack } from '../lib/back'
import { END, divisionsOf, imageNode, noteNodes, pickTarget, quickAdd, rememberedDivision, setJump } from '../lib/quickadd'

export function QuickAdd({ entries, nbs, secs, currentNbId, lastId }: { entries: Entry[]; nbs: Notebook[]; secs: Section[]; currentNbId?: string; lastId?: string }) {
  const [mode, setMode] = useState<'note' | 'image'>('note')
  const [picked, setPicked] = useState('')
  const [pickOpen, setPickOpen] = useState(false)
  const [q, setQ] = useState('')
  const [div, setDiv] = useState(END)
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [caption, setCaption] = useState('')
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const fileInp = useRef<HTMLInputElement>(null)

  const auto = pickTarget(entries, currentNbId, lastId)
  const target = entries.find(e => e.id === picked) || auto
  const divs = useMemo(() => divisionsOf(target?.doc), [target?.doc])
  const isToday = target?.date === todayISO()

  // remembered division per entry (falls back to End of page)
  useEffect(() => {
    if (!target) return
    let live = true
    rememberedDivision(target.id).then(d => { if (live) setDiv(d === END || divs.some(x => x.name === d) ? d : END) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.id, divs.map(d => d.name).join('|')])

  useEffect(() => bus.on('entry-created', (id: string) => { setPicked(id); setPickOpen(false) }), [])
  useEffect(() => { if (!file) { setPreview(''); return } const u = URL.createObjectURL(file); setPreview(u); return () => URL.revokeObjectURL(u) }, [file])

  // paste an image anywhere on Home (unless typing in another field)
  useEffect(() => {
    const f = (ev: ClipboardEvent) => {
      const img = Array.from(ev.clipboardData?.files || []).find(x => x.type.startsWith('image/'))
      if (!img) return
      const a = document.activeElement as HTMLElement | null
      const typingElsewhere = a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !root.current?.contains(a)
      if (typingElsewhere) return
      ev.preventDefault(); setMode('image'); setFile(img)
    }
    window.addEventListener('paste', f); return () => window.removeEventListener('paste', f)
  }, [])

  const divLabel = (d: string) => (d === END ? 'End of page' : d)
  const add = async () => {
    if (!target || busy) return
    const nodes = mode === 'note' ? (text.trim() ? noteNodes(text, target) : []) : file ? [imageNode(await saveImage(file, file.name || 'photo'), caption)] : []
    if (!nodes.length) return
    setBusy(true)
    try {
      const r = await quickAdd(target.id, nodes, div)
      if (mode === 'note') setText(''); else { setFile(null); setCaption('') }
      toast(`Added to ${target.title} › ${divLabel(div)}`, [
        { label: 'Open', run: () => { setJump(target.id, r.index); openEntry(target.id) } },
        { label: 'Undo', run: async () => { toast((await r.undo()) ? 'Removed' : 'Couldn’t undo: the page changed') } },
      ])
    } catch (e: any) { toast('Couldn’t add: ' + e.message) } finally { setBusy(false) }
  }
  const newToday = () => {
    setPickOpen(false)
    const base = target || entries[0]
    bus.emit('new-entry', { notebookId: base?.notebookId || currentNbId, sectionId: base?.sectionId, stage: base?.stage, title: `Notes · ${fmtDate(todayISO())}`, templateId: 'blank', stay: true })
  }
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase()
    return [...entries].sort((a, b) => b.updatedAt - a.updatedAt).filter(e => !ql || e.title.toLowerCase().includes(ql)).slice(0, 40)
  }, [entries, q])
  const takeFile = (f?: File | null) => { if (f && f.type.startsWith('image/')) { setFile(f); setMode('image') } }
  const canAdd = !!target && (mode === 'note' ? !!text.trim() : !!file)

  return (
    <div className={`card qadd ${over ? 'over' : ''}`} ref={root} data-testid="quickadd"
      onDragOver={e => { if (Array.from(e.dataTransfer.items).some(i => i.kind === 'file')) { e.preventDefault(); setOver(true) } }}
      onDragLeave={e => { if (!root.current?.contains(e.relatedTarget as any)) setOver(false) }}
      onDrop={e => { e.preventDefault(); setOver(false); takeFile(Array.from(e.dataTransfer.files).find(f => f.type.startsWith('image/'))) }}>
      <div className="qadd-h">
        <div className="seg sm qadd-mode">
          <button className={mode === 'note' ? 'on' : ''} onClick={() => setMode('note')} data-testid="qa-note">✎ Quick note</button>
          <button className={mode === 'image' ? 'on' : ''} onClick={() => setMode('image')} data-testid="qa-image">▣ Quick image</button>
        </div>
        <div className="qadd-to">
          <span className="qadd-k">Into</span>
          <span className="qadd-pw">
            <button className="qadd-target" onClick={() => setPickOpen(o => !o)} data-testid="qa-target" title="Change which entry this goes to">
              <i style={{ background: nbs.find(n => n.id === target?.notebookId)?.color || '#8B9099' }} />
              <span className="ell">{target ? target.title : 'No entries yet'}</span>
              {target && <span className="qadd-badge">{isToday ? 'today' : picked ? 'picked' : 'last used'}</span>}
              <span className="qadd-chg">change</span>
            </button>
            {pickOpen && <PickBack close={() => setPickOpen(false)} />}
            {pickOpen && (
              <div className="qadd-pop" data-testid="qa-pop">
                <input className="field" autoFocus placeholder="Find an entry…" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Escape' && setPickOpen(false)} />
                <button className="qadd-opt new" onClick={newToday} data-testid="qa-newtoday">＋ New entry for today</button>
                <div className="qadd-list">
                  {list.map(e => (
                    <button key={e.id} className={`qadd-opt ${e.id === target?.id ? 'on' : ''}`} onClick={() => { setPicked(e.id); setPickOpen(false); setQ('') }}>
                      <i style={{ background: nbs.find(n => n.id === e.notebookId)?.color }} />
                      <span className="ell">{e.title}</span>
                      <span className="muted small qadd-meta">{secs.find(s => s.id === e.sectionId)?.name} · {fmtDate(e.date)}</span>
                    </button>
                  ))}
                  {!list.length && <div className="muted small" style={{ padding: 8 }}>No matching entries.</div>}
                </div>
              </div>
            )}
          </span>
          <span className="qadd-k">under</span>
          <select className="sel qadd-div" value={div} onChange={e => setDiv(e.target.value)} data-testid="qa-div" title="Which part of the page">
            {divs.map(d => <option key={d.index} value={d.name}>§ {d.name}</option>)}
            <option value={END}>End of page</option>
          </select>
        </div>
      </div>
      {mode === 'note' ? (
        <textarea className="field qadd-ta" rows={3} value={text} data-testid="qa-text"
          placeholder="What happened? e.g. Dropped Kp to 0.6, overshoot is under 1 cm"
          onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); add() } }} />
      ) : (
        <div className="qadd-img">
          {preview ? (
            <>
              <img src={preview} alt="" className="qadd-prev" />
              <div className="qadd-cap">
                <input className="field" value={caption} placeholder="Caption (optional) · numbered Fig automatically" onChange={e => setCaption(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} data-testid="qa-caption" />
                <button className="btn sm" onClick={() => setFile(null)}>Remove</button>
              </div>
            </>
          ) : (
            <button className="qadd-drop" onClick={async () => { if (isNative) takeFile(await pickImage()); else fileInp.current?.click() }} data-testid="qa-drop">
              <b>{isNative ? 'Take or choose a photo' : 'Choose a photo'}</b><span className="muted small">{isNative ? 'camera or gallery' : 'or drop / paste one here'}</span>
            </button>
          )}
          <input ref={fileInp} type="file" accept="image/*" hidden data-testid="qa-file" onChange={e => { takeFile(e.target.files?.[0]); e.target.value = '' }} />
        </div>
      )}
      <div className="qadd-f">
        <span className="muted small qadd-hint">{mode === 'note' ? 'Ctrl + Enter to add · time-stamped' : 'Goes in as an image block with a Fig number'}</span>
        <span className="sp" />
        <button className="btn p sm" disabled={!canAdd || busy} onClick={add} data-testid="qa-add">Add to page</button>
      </div>
    </div>
  )
}

function PickBack({ close }: { close: () => void }) { useBack(true, close); return null }
