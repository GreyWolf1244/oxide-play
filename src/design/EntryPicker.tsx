/* "Which entry?" picker for new designs and "Copy to another entry".
   Defaults to the Home quick-add target: today's entry in the current notebook, else the last one used. */
import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getKV, type Entry } from '../db'
import { useVisibleNotebooks } from '../App'
import { Modal } from '../components/ui'
import { bus } from '../lib/bus'
import { canEdit } from '../lib/cloud'
import { fmtDate, todayISO } from '../lib/meta'
import { pickTarget } from '../lib/quickadd'

export function EntryPicker({ title, ok, note, excludeId, allowNew = true, onPick, onClose }: { title: string; ok: string; note?: string; excludeId?: string; allowNew?: boolean; onPick: (e: Entry) => void; onClose: () => void }) {
  const nbs = useVisibleNotebooks().filter(n => canEdit(n))
  const nbIds = nbs.map(n => n.id).join()
  const entries = useLiveQuery(async () => (await db.entries.toArray()).filter(e => !e.deleted && nbIds.split(',').includes(e.notebookId) && e.id !== excludeId), [nbIds, excludeId]) || []
  const secs = useLiveQuery(() => db.sections.toArray(), []) || []
  const lastId = useLiveQuery(() => getKV<string>('lastEntryId', ''), []) || ''
  const [picked, setPicked] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => bus.on('entry-created', (id: string) => setPicked(id)), [])
  const lastNb = entries.find(e => e.id === lastId)?.notebookId
  const auto = pickTarget(entries, lastNb, lastId)
  const target = entries.find(e => e.id === picked) || auto
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase()
    return [...entries].sort((a, b) => b.updatedAt - a.updatedAt).filter(e => !ql || e.title.toLowerCase().includes(ql)).slice(0, 60)
  }, [entries, q])
  const newToday = () => {
    const base = target || entries[0]
    bus.emit('new-entry', { notebookId: base?.notebookId || nbs[0]?.id, sectionId: base?.sectionId, stage: base?.stage, title: `Design · ${fmtDate(todayISO())}`, templateId: 'blank', stay: true })
  }
  return (
    <Modal title={title} onClose={onClose} width={480}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn p" disabled={!target} onClick={() => target && onPick(target)} data-testid="picker-ok">{ok}</button></>}>
      {note && <p className="muted small" style={{ marginBottom: 10 }}>{note}</p>}
      <div className="pick-target muted small">Goes into: <b data-testid="picker-target">{target ? target.title : 'no entry yet'}</b>{target && <span className="qadd-badge">{picked ? 'picked' : target.date === todayISO() ? 'today' : 'last used'}</span>}</div>
      <input className="field" placeholder="Find an entry…" value={q} onChange={e => setQ(e.target.value)} />
      {allowNew && <button className="qadd-opt new" onClick={newToday} data-testid="picker-new">＋ New entry for today</button>}
      <div className="pick-list">
        {list.map(e => (
          <button key={e.id} className={`qadd-opt ${e.id === target?.id ? 'on' : ''}`} onClick={() => setPicked(e.id)} onDoubleClick={() => onPick(e)}>
            <i style={{ background: nbs.find(n => n.id === e.notebookId)?.color }} />
            <span className="ell">{e.title}</span>
            <span className="muted small qadd-meta">{secs.find(s => s.id === e.sectionId)?.name} · {fmtDate(e.date)}</span>
          </button>
        ))}
        {!list.length && <div className="muted small" style={{ padding: 8 }}>No matching entries you can edit.</div>}
      </div>
    </Modal>
  )
}
