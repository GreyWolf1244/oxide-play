import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Entry, type Notebook, type Section } from '../db'
import { createSection, deleteEntry, deleteSection, openEntry } from '../lib/actions'
import { ask, confirmBox } from '../components/ui'
import { bus } from '../lib/bus'
import { go } from '../lib/router'
import { removeDemo } from '../lib/seed'
import { stageOf } from '../lib/meta'

type Drag = { kind: 'entry' | 'section'; id: string } | null

export function Tree({ nb, activeId }: { nb: Notebook; activeId?: string }) {
  const secs = useLiveQuery(() => db.sections.where('notebookId').equals(nb.id).sortBy('order'), [nb.id]) || []
  const entries = useLiveQuery(() => db.entries.where('notebookId').equals(nb.id).toArray().then(es => es.filter(e => !e.deleted)), [nb.id]) || []
  const [drag, setDrag] = useState<Drag>(null)
  const [over, setOver] = useState<string>('')
  const [menu, setMenu] = useState<string>('')

  const dropOnEntry = async (target: Entry) => {
    if (!drag) return
    if (drag.kind === 'entry' && drag.id !== target.id) {
      const list = entries.filter(e => e.sectionId === target.sectionId && e.id !== drag.id).sort((a, b) => a.order - b.order)
      const idx = list.findIndex(e => e.id === target.id)
      const moving = entries.find(e => e.id === drag.id)!
      list.splice(idx, 0, moving)
      await db.transaction('rw', db.entries, async () => { for (let i = 0; i < list.length; i++) await db.entries.update(list[i].id, { order: i, sectionId: target.sectionId }) })
    }
    setDrag(null); setOver('')
  }
  const dropOnSection = async (s: Section) => {
    if (!drag) return
    if (drag.kind === 'entry') {
      const list = entries.filter(e => e.sectionId === s.id && e.id !== drag.id)
      await db.entries.update(drag.id, { sectionId: s.id, order: list.length ? Math.max(...list.map(e => e.order)) + 1 : 0 })
    } else if (drag.id !== s.id) {
      const list = secs.filter(x => x.id !== drag.id)
      const idx = list.findIndex(x => x.id === s.id)
      list.splice(idx, 0, secs.find(x => x.id === drag.id)!)
      await db.transaction('rw', db.sections, async () => { for (let i = 0; i < list.length; i++) await db.sections.update(list[i].id, { order: i }) })
    }
    setDrag(null); setOver('')
  }
  const renameSection = async (s: Section) => { const n = await ask('Rename section', s.name); if (n?.trim()) db.sections.update(s.id, { name: n.trim() }) }
  const renameEntry = async (e: Entry) => { const n = await ask('Rename entry', e.title); if (n?.trim()) db.entries.update(e.id, { title: n.trim(), updatedAt: Date.now() }) }

  return (
    <div className="tree" onClick={() => setMenu('')}>
      <div className="tree-h">
        <span className="ell" title={nb.name}>{nb.name}</span><span className="sp" />
        <button className="ib" title="Notebook settings" onClick={() => bus.emit('nb-settings', nb.id)}>⋯</button>
        <button className="ib" title="New section" onClick={async () => { const n = await ask('New section', '', 'e.g. “Lift” or “Tournament 2”', 'Create'); if (n?.trim()) createSection(nb.id, n.trim()) }}>＋</button>
      </div>
      {secs.map(s => {
        const es = entries.filter(e => e.sectionId === s.id).sort((a, b) => a.order - b.order)
        return (
          <div key={s.id} className="tree-sec">
            <div className={`tree-s ${over === s.id ? 'over' : ''}`} draggable onDragStart={() => setDrag({ kind: 'section', id: s.id })} onDragEnd={() => { setDrag(null); setOver('') }}
              onDragOver={e => { e.preventDefault(); setOver(s.id) }} onDragLeave={() => setOver('')} onDrop={() => dropOnSection(s)}>
              <button className="tw" onClick={() => db.sections.update(s.id, { collapsed: !s.collapsed })}>{s.collapsed ? '▸' : '▾'}</button>
              <span className="ell" onDoubleClick={() => renameSection(s)}>{s.name}</span>
              <span className="sp" />
              <span className="tree-acts">
                <button className="ib sm" title="New entry in this section" onClick={() => bus.emit('new-entry', { notebookId: nb.id, sectionId: s.id })}>＋</button>
                <button className="ib sm" title="More" onClick={ev => { ev.stopPropagation(); setMenu(menu === s.id ? '' : s.id) }}>⋯</button>
              </span>
              {menu === s.id && (
                <div className="ctx" onClick={ev => ev.stopPropagation()}>
                  <button onClick={() => { setMenu(''); renameSection(s) }}>Rename</button>
                  <button onClick={() => { setMenu(''); bus.emit('new-entry', { notebookId: nb.id, sectionId: s.id }) }}>New entry here</button>
                  <button className="danger" onClick={async () => { setMenu(''); if (await confirmBox(`Delete section “${s.name}”?`, `Its ${es.length} entries will be deleted too. You can undo right after.`)) deleteSection(s) }}>Delete section</button>
                </div>
              )}
            </div>
            {!s.collapsed && es.map(e => (
              <div key={e.id} className={`tree-e ${activeId === e.id ? 'on' : ''} ${over === e.id ? 'over' : ''}`} draggable
                onDragStart={() => setDrag({ kind: 'entry', id: e.id })} onDragEnd={() => { setDrag(null); setOver('') }}
                onDragOver={ev => { if (drag?.kind === 'entry') { ev.preventDefault(); setOver(e.id) } }} onDragLeave={() => setOver('')} onDrop={() => dropOnEntry(e)}
                onClick={() => openEntry(e.id)} onDoubleClick={() => renameEntry(e)} title={`${e.title} · ${stageOf(e.stage).label}`}>
                <i className="dotst" style={{ background: stageOf(e.stage).color }} />
                <span className="tree-et">{e.title}</span>
                <span className="tree-acts"><button className="ib sm" onClick={ev => { ev.stopPropagation(); setMenu(menu === e.id ? '' : e.id) }}>⋯</button></span>
                {menu === e.id && (
                  <div className="ctx" onClick={ev => ev.stopPropagation()}>
                    <button onClick={() => { setMenu(''); renameEntry(e) }}>Rename</button>
                    <button onClick={() => { setMenu(''); go(`print?nb=${nb.id}&e=${e.id}`) }}>Print this entry</button>
                    <button className="danger" onClick={async () => { setMenu(''); if (await confirmBox(`Delete “${e.title}”?`, 'You can undo right after.')) { await deleteEntry(e); if (activeId === e.id) go('nb/' + nb.id) } }}>Delete entry</button>
                  </div>
                )}
              </div>
            ))}
            {!s.collapsed && es.length === 0 && <div className="tree-empty" onDragOver={e => e.preventDefault()} onDrop={() => dropOnSection(s)}>Empty · drop entries here</div>}
          </div>
        )
      })}
      {nb.demo && (
        <div className="demo-note">Sample notebook. <button onClick={async () => { if (await confirmBox('Remove the sample notebook?', 'Sample entries are deleted. Notebooks and sections you added entries to are kept.', 'Remove')) { await removeDemo(); go('') } }}>Remove samples</button></div>
      )}
    </div>
  )
}
