import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { Topbar, useVisibleNotebooks } from '../App'
import { useCloud, teamName } from '../lib/cloud'
import { STAGES, stageOf, fmtDate, ago } from '../lib/meta'
import { BUILTIN_TEMPLATES } from '../lib/templates'
import { bus } from '../lib/bus'
import { go } from '../lib/router'
import { openEntry } from '../lib/actions'
import { StageTag, confirmBox } from '../components/ui'
import { PageThumb } from '../components/PageThumb'

export function NotebooksScreen() {
  const nbs = useVisibleNotebooks()
  const signed = !!useCloud().user
  const entries = useLiveQuery(() => db.entries.toArray().then(e => e.filter(x => !x.deleted)), []) || []
  const secs = useLiveQuery(() => db.sections.toArray(), []) || []
  return (
    <>
      <Topbar><button className="btn p" onClick={() => bus.emit('new-notebook')}>＋ New notebook</button></Topbar>
      <div className="scroll"><div className="page-pad">
        <h2 className="h2">Notebooks</h2>
        <div className="nbgrid">
          {nbs.map(nb => {
            const es = entries.filter(e => e.notebookId === nb.id)
            const pages = es.reduce((a, e) => a + Math.max(1, e.pageCount), 0)
            const last = es.length ? Math.max(...es.map(e => e.updatedAt)) : nb.createdAt
            return (
              <button key={nb.id} className="card nbcard" onClick={() => go('nb/' + nb.id)}>
                <div className="nbspine" style={{ background: nb.color }} />
                <div className="nbc-b">
                  <div className="nbc-t">{nb.name}</div>
                  <div className="muted small">{nb.team}{nb.robot ? ` · ${nb.robot}` : ''}</div>
                  <div className="nbc-s">{secs.filter(s => s.notebookId === nb.id).length} sections · {es.length} entries · {pages} pages</div>
                  <div className="muted small">Edited {ago(last)}{signed ? ` · ${nb.scope !== 'cloud' ? 'this device only' : nb.teamId ? teamName(nb.teamId) : 'personal'}` : ''}</div>
                </div>
              </button>
            )
          })}
          <button className="card nbcard add" onClick={() => bus.emit('new-notebook')}>＋ New notebook</button>
        </div>
      </div></div>
    </>
  )
}

export function AllPagesScreen() {
  const entries = useLiveQuery(() => db.entries.toArray().then(e => e.filter(x => !x.deleted)), []) || []
  const nbs = useLiveQuery(() => db.notebooks.toArray(), []) || []
  const secs = useLiveQuery(() => db.sections.toArray(), []) || []
  const [stage, setStage] = useState('')
  const [nb, setNb] = useState('')
  const [view, setView] = useState<'cards' | 'list'>('cards')
  const list = entries.filter(e => (!stage || e.stage === stage) && (!nb || e.notebookId === nb)).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt)
  return (
    <>
      <Topbar><button className="btn p" onClick={() => bus.emit('new-entry', {})}>＋ New entry</button></Topbar>
      <div className="scroll"><div className="page-pad">
        <div className="row-h">
          <h2 className="h2">All pages <span className="muted">· {list.length}</span></h2><span className="sp" />
          <select className="sel" value={nb} onChange={e => setNb(e.target.value)}><option value="">All notebooks</option>{nbs.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}</select>
          <select className="sel" value={stage} onChange={e => setStage(e.target.value)}><option value="">Any stage</option>{STAGES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
          <span className="seg sm"><button className={view === 'cards' ? 'on' : ''} onClick={() => setView('cards')}>Cards</button><button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>List</button></span>
        </div>
        {view === 'cards' ? (
          <div className="recent wide">
            {list.map(e => (
              <button key={e.id} className="rc" onClick={() => openEntry(e.id)}>
                <PageThumb entry={e} height={150} />
                <div className="rc-t ell">{e.title}</div>
                <div className="rc-m"><StageTag stage={stageOf(e.stage)} /><span className="muted small ell">{e.author.split(' ')[0]} · {fmtDate(e.date)}</span></div>
              </button>
            ))}
          </div>
        ) : (
          <table className="dtable">
            <thead><tr><th>Title</th><th>Stage</th><th>Notebook · section</th><th>Author</th><th>Date</th><th>Pages</th></tr></thead>
            <tbody>{list.map(e => (
              <tr key={e.id} onClick={() => openEntry(e.id)}>
                <td>{e.title}</td><td><StageTag stage={stageOf(e.stage)} /></td>
                <td className="muted">{nbs.find(n => n.id === e.notebookId)?.name} · {secs.find(s => s.id === e.sectionId)?.name}</td>
                <td>{e.author}</td><td>{fmtDate(e.date)}</td><td>{e.pageCount}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
        {!list.length && <div className="muted">No pages match.</div>}
      </div></div>
    </>
  )
}

export function TemplatesScreen() {
  const user = useLiveQuery(() => db.templates.toArray(), []) || []
  return (
    <>
      <Topbar><button className="btn p" onClick={() => bus.emit('new-entry', {})}>＋ New entry</button></Topbar>
      <div className="scroll"><div className="page-pad">
        <h2 className="h2">Templates</h2>
        <p className="muted" style={{ marginBottom: 16 }}>One for each design stage, plus meeting notes, tournament recaps and code explanations. Save any page as your own template from the editor’s Page tab.</p>
        <div className="tplgrid big">
          {BUILTIN_TEMPLATES.map(t => (
            <button key={t.id} className="tpl" onClick={() => bus.emit('new-entry', { templateId: t.id })}>
              <div className="tpl-n">{t.name}</div><div className="tpl-d">{t.description}</div>
              {t.stage && <StageTag stage={stageOf(t.stage)} />}
            </button>
          ))}
        </div>
        <h3 className="h3">Your templates</h3>
        {user.length === 0 && <p className="muted small">None yet.</p>}
        <div className="tplgrid big">
          {user.map(t => (
            <div key={t.id} className="tpl">
              <button className="tpl-main" onClick={() => bus.emit('new-entry', { templateId: t.id })}><div className="tpl-n">{t.name}</div><div className="tpl-d">{t.description}</div>{t.stage && <StageTag stage={stageOf(t.stage)} />}</button>
              <button className="btn sm" onClick={async () => { if (await confirmBox(`Delete template “${t.name}”?`)) db.templates.delete(t.id) }}>Delete</button>
            </div>
          ))}
        </div>
      </div></div>
    </>
  )
}

export function DesignScreen() {
  return (
    <>
      <Topbar />
      <div className="scroll"><div className="design-ph">
        <div className="dp-art">
          <svg viewBox="0 0 320 200" width="320" height="200">
            <path d="M40 150 C 90 30, 170 30, 200 110 S 280 170, 290 60" fill="none" stroke="#A99BFF" strokeWidth="3" />
            {[[40, 150], [90, 30], [170, 30], [200, 110], [280, 170], [290, 60]].map(([x, y], i) => <rect key={i} x={x - 5} y={y - 5} width="10" height="10" rx="2" fill={i % 3 === 0 ? '#F2A65A' : '#1A1D22'} stroke="#F2A65A" strokeWidth="2" />)}
            <line x1="90" y1="30" x2="40" y2="150" stroke="#3a3f48" strokeDasharray="4 4" /><line x1="170" y1="30" x2="200" y2="110" stroke="#3a3f48" strokeDasharray="4 4" />
          </svg>
        </div>
        <span className="soon big">Later</span>
        <h2 className="h2">Design tools are coming</h2>
        <p className="muted">Vector shapes with editable points, so you can draw mechanisms, field paths and logos right inside a notebook page. It will drop into pages as a new block, next to images and decision matrices.</p>
      </div></div>
    </>
  )
}
