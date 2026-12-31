/* Design tab: every drawing across the notebooks you can see, plus "New design". */
import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { Topbar, useVisibleNotebooks } from '../App'
import { DesignSVG } from '../design/render'
import { designNode, designsOf, emptyScene } from '../design/model'
import { EntryPicker } from '../design/EntryPicker'
import { quickAdd, END } from '../lib/quickadd'
import { go } from '../lib/router'
import { fmtDate } from '../lib/meta'
import { toast } from '../components/ui'
import { canEdit } from '../lib/cloud'

export function DesignScreen() {
  const nbs = useVisibleNotebooks()
  const nbIds = nbs.map(n => n.id).join()
  const entries = useLiveQuery(async () => (await db.entries.toArray()).filter(e => !e.deleted && nbIds.split(',').includes(e.notebookId)), [nbIds]) || []
  const [q, setQ] = useState('')
  const [picking, setPicking] = useState(false)
  const all = useMemo(() => entries.flatMap(e => designsOf(e.doc).map(d => ({ ...d, entry: e }))).sort((a, b) => b.entry.updatedAt - a.entry.updatedAt), [entries])
  const ql = q.trim().toLowerCase()
  const list = all.filter(d => !ql || [d.caption, d.entry.title, nbs.find(n => n.id === d.entry.notebookId)?.name || ''].join(' ').toLowerCase().includes(ql))
  const open = async (entryId: string, did: string) => { await db.kv.put({ key: 'lastEntryId', value: entryId }); go(`e/${entryId}?design=${did}`) }
  const create = async (entryId: string) => {
    setPicking(false)
    const n = designNode(emptyScene())
    try { await quickAdd(entryId, [n], END); open(entryId, n.attrs.did) } catch (e: any) { toast('Couldn’t add the drawing: ' + e.message) }
  }
  const canCreate = nbs.some(n => canEdit(n))
  return (
    <>
      <Topbar>{canCreate && <button className="btn p" onClick={() => setPicking(true)} data-testid="design-new">＋ <span className="hide-m">New design</span><span className="show-m">New</span></button>}</Topbar>
      <div className="scroll">
        <div className="page-pad design-tab">
          <div className="dt-head">
            <div>
              <h2 className="h2">Design</h2>
              <p className="muted">Vector drawings with editable points, to scale with dimension lines. Each one lives on a notebook page as a figure.</p>
            </div>
            {all.length > 3 && <input className="field dt-search" placeholder="Find a drawing…" value={q} onChange={e => setQ(e.target.value)} />}
          </div>
          {all.length === 0 ? (
            <div className="design-ph">
              <div className="dp-art">
                <svg viewBox="0 0 320 200" width="320" height="200">
                  <path d="M40 150 C 90 30, 170 30, 200 110 S 280 170, 290 60" fill="none" stroke="#A99BFF" strokeWidth="3" />
                  {[[40, 150], [90, 30], [170, 30], [200, 110], [280, 170], [290, 60]].map(([x, y], i) => <rect key={i} x={x - 5} y={y - 5} width="10" height="10" rx="2" fill={i % 3 === 0 ? '#F2A65A' : '#1A1D22'} stroke="#F2A65A" strokeWidth="2" />)}
                  <line x1="90" y1="30" x2="40" y2="150" stroke="#3a3f48" strokeDasharray="4 4" /><line x1="170" y1="30" x2="200" y2="110" stroke="#3a3f48" strokeDasharray="4 4" />
                </svg>
              </div>
              <h2 className="h2">No drawings yet</h2>
              <p className="muted">Sketch a drivetrain to scale, a field path or a logo. It goes onto a page as a numbered figure and prints as crisp vectors.</p>
              {canCreate && <button className="btn p" onClick={() => setPicking(true)}>＋ New design</button>}
            </div>
          ) : (
            <div className="dt-grid" data-testid="design-grid">
              {list.map(d => {
                const nb = nbs.find(n => n.id === d.entry.notebookId)
                return (
                  <button key={d.entry.id + d.did} className="card dt-card" onClick={() => open(d.entry.id, d.did)} data-testid="design-card">
                    <div className="dt-thumb"><DesignSVG scene={d.scene} pre="t" />{!d.scene.items.length && <span className="muted small dt-empty">Empty</span>}</div>
                    <div className="dt-meta">
                      <div className="dt-t ell">{d.caption || `Drawing ${d.index + 1}`}</div>
                      <div className="muted small ell"><i className="dt-dot" style={{ background: nb?.color }} />{d.entry.title} · {fmtDate(d.entry.date)}</div>
                    </div>
                  </button>
                )
              })}
              {!list.length && <div className="muted">Nothing matches “{q}”.</div>}
            </div>
          )}
        </div>
      </div>
      {picking && <EntryPicker title="New design" ok="Create drawing" note="The drawing goes at the end of the entry’s page as a numbered figure, then opens in the editor." onPick={e => create(e.id)} onClose={() => setPicking(false)} />}
    </>
  )
}
