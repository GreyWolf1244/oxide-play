import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, setKV, type StageId } from './db'
import { useRoute, go } from './lib/router'
import { useSettings, saveSetting } from './lib/settings'
import { bus } from './lib/bus'
import { initials, STAGES, stageOf, fmtDate } from './lib/meta'
import { BUILTIN_TEMPLATES } from './lib/templates'
import { createEntry, createNotebook, openEntry, purgeDeleted } from './lib/actions'
import { seedDemo, migrateSampleDivisions } from './lib/seed'
import { DialogHost, Modal, StageTag, toast } from './components/ui'
import { importBackup } from './lib/backup'
import { pickBackupFile } from './lib/native'
import { useBack } from './lib/back'
import Home from './screens/Home'
import EditorScreen from './editor/EditorScreen'
import { NotebooksScreen, AllPagesScreen, TemplatesScreen, DesignScreen } from './screens/Lists'
import SettingsScreen from './screens/Settings'
import PrintStudio from './print/PrintStudio'

const NAV = [
  { id: '', icon: '⌂', label: 'Home' },
  { id: 'notebooks', icon: '▤', label: 'Notebooks' },
  { id: 'pages', icon: '❏', label: 'All pages' },
  { id: 'templates', icon: '◫', label: 'Templates' },
  { id: 'print', icon: '⎙', label: 'Print Studio' },
  { id: 'design', icon: '✦', label: 'Design', later: true },
]

function Sidebar({ active, activeNb }: { active: string; activeNb?: string }) {
  const nbs = useLiveQuery(() => db.notebooks.orderBy('order').toArray(), []) || []
  return (
    <aside className="side">
      <div className="logo" onClick={() => go('')}><div className="mk">G</div><span>Graphite</span></div>
      {NAV.map(n => (
        <a key={n.id} href={'#/' + n.id} className={`nav ${active === n.id ? 'on' : ''}`}><i>{n.icon}</i>{n.label}{n.later && <span className="soon">Later</span>}</a>
      ))}
      <div className="sh">Notebooks <button className="ib sm" title="New notebook" onClick={() => bus.emit('new-notebook')}>＋</button></div>
      <div className="nblist">
        {nbs.map(nb => (
          <a key={nb.id} href={'#/nb/' + nb.id} className={`nav ${activeNb === nb.id ? 'on' : ''}`}><i style={{ color: nb.color }}>●</i><span className="ell">{nb.name}</span></a>
        ))}
      </div>
      <div style={{ flex: 1 }} />
      <a href="#/settings" className={`nav ${active === 'settings' ? 'on' : ''}`}><i>⚙</i>Settings</a>
      <div className="nav dim" title="Everything is stored in this browser (IndexedDB). Use Settings → Backup to save a copy."><i>☁</i>Saved on this device</div>
    </aside>
  )
}

export function Topbar({ children, lead }: { children?: ReactNode; lead?: ReactNode }) {
  const s = useSettings()
  return (
    <div className="top">
      {lead}
      <button className="search" onClick={() => bus.emit('search')}><span>⌕</span> Search pages, blocks, tags<span className="kbd">Ctrl K</span></button>
      <div className="sp" />
      {children}
      <a className="av" href="#/settings" title="Settings">{initials(s?.name || 'D')}</a>
    </div>
  )
}

/* ---------------- Onboarding ---------------- */
function Onboarding() {
  const [name, setName] = useState('Daniel')
  const [team, setTeam] = useState('56721K')
  const [demo, setDemo] = useState(true)
  const [busy, setBusy] = useState(false)
  const start = async () => {
    setBusy(true)
    await setKV('name', name.trim() || 'Daniel'); await setKV('team', team.trim() || '56721K')
    if (demo) {
      const r = await seedDemo(team.trim() || '56721K', (name.trim() || 'Daniel') + (name.trim().includes(' ') ? '' : ' Drew'))
      await setKV('lastEntryId', r.lastEntry)
    } else {
      await createNotebook('My notebook', team)
    }
    await setKV('onboarded', true)
  }
  return (
    <div className="onb">
      <div className="onb-card">
        <div className="logo big"><div className="mk">G</div><span>Graphite</span></div>
        <h1>Your engineering notebook, all in one place.</h1>
        <p className="muted">Everything stays in this browser on this device. You can back it up to a file any time.</p>
        <label className="lbl">What should we call you?</label>
        <input className="field" autoFocus value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && start()} />
        <label className="lbl">Team number</label>
        <input className="field" value={team} onChange={e => setTeam(e.target.value)} />
        <label className="chk"><input type="checkbox" checked={demo} onChange={e => setDemo(e.target.checked)} /> Add the sample “Ridge · 2026–27” notebook (removable any time)</label>
        <button className="btn p lg" disabled={busy} onClick={start}>{busy ? 'Setting up…' : 'Start →'}</button>
      </div>
    </div>
  )
}

/* ---------------- New entry ---------------- */
function NewEntryModal({ init, onClose }: { init: { templateId?: string; notebookId?: string; sectionId?: string; stage?: StageId; title?: string; stay?: boolean }; onClose: () => void }) {
  const nbs = useLiveQuery(() => db.notebooks.orderBy('order').toArray(), []) || []
  const userTpls = useLiveQuery(() => db.templates.toArray(), []) || []
  const [nbId, setNb] = useState(init.notebookId || '')
  const secs = useLiveQuery(async () => (nbId ? await db.sections.where('notebookId').equals(nbId).sortBy('order') : []), [nbId]) || []
  const [secId, setSec] = useState(init.sectionId || '')
  const [tpl, setTpl] = useState(init.templateId || 'blank')
  const [title, setTitle] = useState(init.title || '')
  const [stage, setStage] = useState<StageId>(init.stage || 'identify')
  const firstTpl = useRef(true)
  useEffect(() => { if (!nbId && nbs.length) setNb(nbs[0].id) }, [nbs, nbId])
  useEffect(() => { if (secs.length && !secs.find(s => s.id === secId)) setSec(secs[secs.length - 1].id) }, [secs, secId])
  useEffect(() => {
    // the stage passed in (e.g. from Home quick add: the last entry's stage) wins until a template is picked
    if (firstTpl.current && init.stage) { firstTpl.current = false; return }
    firstTpl.current = false
    const b = BUILTIN_TEMPLATES.find(t => t.id === tpl); const u = userTpls.find(t => t.id === tpl)
    const st = (b?.stage || u?.stage) as StageId; if (st) setStage(st)
  }, [tpl, userTpls])
  const all = [{ id: 'blank', name: 'Blank page', description: 'Start from an empty page.', stage: '' }, ...BUILTIN_TEMPLATES, ...userTpls.map(t => ({ ...t, user: true }))]
  const create = async () => {
    if (!nbId || !secId) return
    const b = BUILTIN_TEMPLATES.find(t => t.id === tpl); const u = userTpls.find(t => t.id === tpl)
    const doc = b ? b.doc() : u ? JSON.parse(JSON.stringify(u.doc)) : undefined
    const e = await createEntry({ notebookId: nbId, sectionId: secId, title: title.trim() || (b && tpl !== 'blank' ? b.name : u ? u.name : 'Untitled entry'), stage, doc })
    onClose()
    if (init.stay) bus.emit('entry-created', e.id); else openEntry(e.id)
  }
  return (
    <Modal title="New entry" onClose={onClose} width={760} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn p" onClick={create} data-testid="create-entry">{init.stay ? 'Create & use for quick add' : 'Create entry'}</button></>}>
      <div className="grid2">
        <div><label className="lbl">Title</label><input className="field" autoFocus placeholder="e.g. Intake v4: hood test" value={title} onChange={e => setTitle(e.target.value)} onKeyDown={e => e.key === 'Enter' && create()} /></div>
        <div><label className="lbl">Design stage</label><select className="field" value={stage} onChange={e => setStage(e.target.value as StageId)}>{STAGES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></div>
        <div><label className="lbl">Notebook</label><select className="field" value={nbId} onChange={e => { setNb(e.target.value); setSec('') }}>{nbs.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}</select></div>
        <div><label className="lbl">Section</label><select className="field" value={secId} onChange={e => setSec(e.target.value)}>{secs.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
      </div>
      <label className="lbl" style={{ marginTop: 14 }}>Template</label>
      <div className="tplgrid">
        {all.map((t: any) => (
          <button key={t.id} className={`tpl ${tpl === t.id ? 'on' : ''}`} onClick={() => setTpl(t.id)}>
            <div className="tpl-n">{t.name}{t.user && <span className="soon">Yours</span>}</div>
            <div className="tpl-d">{t.description}</div>
            {t.stage && <StageTag stage={stageOf(t.stage)} />}
          </button>
        ))}
      </div>
    </Modal>
  )
}

/* ---------------- Search palette ---------------- */
function SearchPalette({ onClose }: { onClose: () => void }) {
  useBack(true, onClose)
  const [q, setQ] = useState('')
  const [idx, setIdx] = useState(0)
  const entries = useLiveQuery(() => db.entries.toArray(), []) || []
  const secs = useLiveQuery(() => db.sections.toArray(), []) || []
  const nbs = useLiveQuery(() => db.notebooks.toArray(), []) || []
  const results = useMemo(() => {
    const ql = q.trim().toLowerCase()
    const cmds = [
      { kind: 'Action', title: 'New entry', sub: 'Pick a template', run: () => bus.emit('new-entry', {}) },
      { kind: 'Action', title: 'Open Print Studio', sub: 'Print or export PDF', run: () => go('print') },
      { kind: 'Action', title: 'Settings', sub: 'Name, hero images, backup', run: () => go('settings') },
      { kind: 'Action', title: 'Templates', sub: 'Design-stage templates', run: () => go('templates') },
    ]
    const live = entries.filter(e => !e.deleted)
    if (!ql) return [...live.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6).map(e => ({ kind: 'Recent', title: e.title, sub: `${nbs.find(n => n.id === e.notebookId)?.name || ''} · ${secs.find(s => s.id === e.sectionId)?.name || ''}`, stage: e.stage, run: () => openEntry(e.id) })), ...cmds]
    const out: any[] = []
    for (const e of live) {
      const sec = secs.find(s => s.id === e.sectionId)?.name || ''
      const hay = [e.title, e.tags.join(' '), stageOf(e.stage).label, e.author, sec].join(' ').toLowerCase()
      const ti = e.text.toLowerCase().indexOf(ql)
      let score = 0
      if (e.title.toLowerCase().includes(ql)) score += 10
      if (hay.includes(ql)) score += 4
      if (ti >= 0) score += 2
      if (!score) continue
      const snip = ti >= 0 ? '…' + e.text.slice(Math.max(0, ti - 30), ti + 60).replace(/\n/g, ' ') + '…' : `${sec} · ${e.tags.map(t => '#' + t).join(' ')}`
      out.push({ kind: 'Entry', title: e.title, sub: snip, stage: e.stage, score, run: () => openEntry(e.id) })
    }
    for (const s of secs) if (s.name.toLowerCase().includes(ql)) out.push({ kind: 'Section', title: s.name, sub: nbs.find(n => n.id === s.notebookId)?.name, score: 5, run: () => go('nb/' + s.notebookId) })
    for (const n of nbs) if (n.name.toLowerCase().includes(ql)) out.push({ kind: 'Notebook', title: n.name, sub: 'Notebook', score: 6, run: () => go('nb/' + n.id) })
    out.sort((a, b) => b.score - a.score)
    return [...out.slice(0, 30), ...cmds.filter(c => c.title.toLowerCase().includes(ql))]
  }, [q, entries, secs, nbs])
  useEffect(() => setIdx(0), [q])
  const pick = (r: any) => { onClose(); r.run() }
  return (
    <div className="gx-overlay top" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="palette">
        <input autoFocus className="pal-in" placeholder="Search pages, blocks, tags, or type a command…" value={q} onChange={e => setQ(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(i => Math.min(results.length - 1, i + 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(i => Math.max(0, i - 1)) }
            if (e.key === 'Enter' && results[idx]) pick(results[idx])
            if (e.key === 'Escape') onClose()
          }} />
        <div className="pal-list">
          {results.length === 0 && <div className="pal-empty">Nothing matches “{q}”.</div>}
          {results.map((r: any, i) => (
            <div key={i} className={`pal-row ${i === idx ? 'on' : ''}`} onMouseEnter={() => setIdx(i)} onMouseDown={() => pick(r)}>
              <span className="pal-k">{r.kind}</span>
              <div className="pal-t"><div className="ell">{r.title}</div><div className="pal-s ell">{r.sub}</div></div>
              {r.stage && <StageTag stage={stageOf(r.stage)} />}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const settings = useSettings()
  const route = useRoute()
  const [newEntry, setNewEntry] = useState<any>(null)
  const [search, setSearch] = useState(false)
  const purged = useRef(false)
  const routeNb = useLiveQuery(async () => (route.parts[0] === 'e' && route.parts[1] ? (await db.entries.get(route.parts[1]))?.notebookId ?? '' : ''), [route.parts.join('/')])
  useEffect(() => { if (!purged.current) { purged.current = true; purgeDeleted(); migrateSampleDivisions() } }, [])
  useEffect(() => bus.on('new-entry', (o: any) => setNewEntry(o || {})), [])
  useEffect(() => bus.on('search', () => setSearch(true)), [])
  useEffect(() => bus.on('new-notebook', async () => {
    const { ask } = await import('./components/ui')
    const name = await ask('New notebook', '', 'Give it a name, e.g. “Ridge · 2027–28”.', 'Create')
    if (name?.trim()) { const nb = await createNotebook(name.trim(), settings?.team || ''); go('nb/' + nb.id) }
  }), [settings?.team])
  useEffect(() => bus.on('import', async () => {
    const f = await pickBackupFile(); if (!f) return
    try { if (await importBackup(f)) { toast('Backup imported'); go('') } } catch (err: any) { toast('Import failed: ' + err.message) }
  }), [])
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(s => !s) } }
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  }, [])

  if (!settings) return <div className="boot" />
  if (!settings.onboarded) return <><Onboarding /><DialogHost /></>

  const [p0, p1] = route.parts
  let screen: ReactNode, active = p0 || '', activeNb: string | undefined
  switch (p0) {
    case undefined: screen = <Home />; break
    case 'notebooks': screen = <NotebooksScreen />; break
    case 'pages': screen = <AllPagesScreen />; break
    case 'templates': screen = <TemplatesScreen />; break
    case 'print': screen = <PrintStudio notebookId={route.query.get('nb') || undefined} entryId={route.query.get('e') || undefined} />; break
    case 'design': screen = <DesignScreen />; break
    case 'settings': screen = <SettingsScreen />; break
    case 'nb': screen = <EditorScreen key={'nb' + p1} notebookId={p1} />; active = 'notebooks'; activeNb = p1; break
    case 'e': screen = <EditorScreen key={'e' + p1} entryId={p1} />; active = 'notebooks'; activeNb = routeNb || undefined; break
    default: screen = <Home />
  }
  return (
    <div className="app">
      <Sidebar active={active} activeNb={activeNb} />
      <main className="main">{screen}</main>
      {newEntry && <NewEntryModal init={newEntry} onClose={() => setNewEntry(null)} />}
      {search && <SearchPalette onClose={() => setSearch(false)} />}
      <DialogHost />
    </div>
  )
}
export { fmtDate, saveSetting }
