import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Entry } from '../db'
import { Topbar } from '../App'
import { useSettings } from '../lib/settings'
import { STAGES, stageOf, fmtDate, ago, greeting } from '../lib/meta'
import { bus } from '../lib/bus'
import { go } from '../lib/router'
import { openEntry } from '../lib/actions'
import { StageTag } from '../components/ui'
import { PageThumb } from '../components/PageThumb'
import { QuickAdd } from './QuickAdd'
import { UplinkBanner } from './Updates'
import { InviteBanner } from './Account'
import h1 from '../assets/hero/hero1.webp'
import h2 from '../assets/hero/hero2.webp'
import h3 from '../assets/hero/hero3.webp'

export const BUILTIN_HEROES = [{ id: 'builtin-1', url: h1 }, { id: 'builtin-2', url: h2 }, { id: 'builtin-3', url: h3 }]

export function useHeroImages() {
  const s = useSettings()
  const user = useLiveQuery(() => db.heroes.orderBy('order').toArray(), [])
  return useMemo(() => {
    if (!s || !user) return null
    const out = BUILTIN_HEROES.filter(h => !s.hiddenHeroes.includes(h.id)).map(h => ({ ...h, builtIn: true }))
    for (const h of user) out.push({ id: h.id, url: URL.createObjectURL(h.blob), builtIn: false })
    return out.length ? out : BUILTIN_HEROES.slice(0, 1).map(h => ({ ...h, builtIn: true }))
  }, [s?.hiddenHeroes.join(','), user])
}

function Hero({ children }: { children: any }) {
  const imgs = useHeroImages()
  const [cur, setCur] = useState(-1)
  const [prev, setPrev] = useState(-1)
  useEffect(() => {
    if (!imgs || cur >= 0) return
    const last = Number(localStorage.getItem('gx-hero') ?? -1)
    const n = (last + 1) % imgs.length
    localStorage.setItem('gx-hero', String(n))
    setCur(n)
  }, [imgs, cur])
  useEffect(() => {
    if (!imgs || imgs.length < 2 || cur < 0) return
    const t = setInterval(() => { setPrev(cur); setCur(c => (c + 1) % imgs.length) }, 14000)
    return () => clearInterval(t)
  }, [imgs, cur])
  const show = (i: number) => { if (i !== cur) { setPrev(cur); setCur(i); localStorage.setItem('gx-hero', String(i)) } }
  return (
    <div className="hero">
      {imgs && imgs.map((im, i) => (
        <div key={im.id} className={`hero-img ${i === cur ? 'on' : ''} ${i === prev ? 'was' : ''}`} style={{ backgroundImage: `url(${im.url})` }} />
      ))}
      <div className="hero-shade" />
      <div className="hero-body">{children}</div>
      <div className="hero-dots">
        {imgs && imgs.length > 1 && imgs.map((_, i) => <button key={i} className={i === cur ? 'on' : ''} aria-label={`Image ${i + 1}`} onClick={() => show(i)} />)}
        <span className="hero-note">⟳ new view each visit</span>
      </div>
    </div>
  )
}

export default function Home() {
  const s = useSettings()
  const entries = useLiveQuery(() => db.entries.toArray().then(es => es.filter(e => !e.deleted)), []) || []
  const nbs = useLiveQuery(() => db.notebooks.orderBy('order').toArray(), []) || []
  const secs = useLiveQuery(() => db.sections.toArray(), []) || []
  const last = entries.find(e => e.id === s?.lastEntryId) || [...entries].sort((a, b) => b.updatedAt - a.updatedAt)[0]
  const nb = nbs.find(n => n.id === last?.notebookId) || nbs[0]
  const nbEntries = entries.filter(e => e.notebookId === nb?.id)
  const pages = nbEntries.reduce((a, e) => a + Math.max(1, e.pageCount || 1), 0)
  const lastEdit = nbEntries.length ? Math.max(...nbEntries.map(e => e.updatedAt)) : 0
  const recent = [...entries].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4)
  const counts = STAGES.map(st => ({ ...st, n: nbEntries.filter(e => e.stage === st.id).length }))
  const max = Math.max(1, ...counts.map(c => c.n))
  const thin = [...counts].sort((a, b) => a.n - b.n)[0]
  const now = new Date()
  const dateLine = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

  const quick = async (tplId: string) => {
    const sec = last ? last.sectionId : secs.find(x => x.notebookId === nb?.id)?.id
    if (!nb || !sec) return bus.emit('new-entry', { templateId: tplId })
    bus.emit('new-entry', { templateId: tplId, notebookId: last?.notebookId || nb.id, sectionId: sec })
  }

  return (
    <>
      <Topbar>
        <button className="btn hide-m" onClick={() => bus.emit('import')}>⇪ Import</button>
        <button className="btn p" onClick={() => bus.emit('new-entry', {})}>＋ <span className="hide-m">New entry</span><span className="show-m">New</span></button>
      </Topbar>
      <div className="scroll">
        <div className="home">
          <UplinkBanner />
          <InviteBanner />
          <Hero>
            <div className="hero-date">{dateLine} · {greeting(now)}</div>
            <h1 className="hello">Hello, {s?.name || 'Daniel'}</h1>
            {nb && <div className="hero-stats">{nb.name.split('·')[0].trim()} notebook · {nbEntries.length} entries · {pages} pages{lastEdit ? ` · last edit ${ago(lastEdit)}` : ''}</div>}
            <div className="hero-btns">
              {last && <button className="btn p" onClick={() => openEntry(last.id)}>Continue: {last.title.length > 26 ? last.title.slice(0, 24) + '…' : last.title} →</button>}
              {nb && <button className="btn glass" onClick={() => go('nb/' + nb.id)}>Open notebook</button>}
            </div>
          </Hero>
          <div className="qa">
            {[
              { i: '✎', t: 'New entry', s: 'Pick a template', run: () => bus.emit('new-entry', {}) },
              { i: '▦', t: 'Decision matrix', s: 'Weighted scoring', run: () => quick('tpl-select') },
              { i: '⌁', t: 'Test log', s: 'Trials + chart', run: () => quick('tpl-test') },
              { i: '⎙', t: 'Print Studio', s: `Last: ${s?.lastPreset || 'Judging copy'}`, run: () => go('print') },
            ].map(q => (
              <button key={q.t} className="card qa-card" onClick={q.run}><div className="qa-i">{q.i}</div><div><div className="qa-t">{q.t}</div><div className="muted small">{q.s}</div></div></button>
            ))}
          </div>
          <QuickAdd entries={entries} nbs={nbs} secs={secs} currentNbId={nb?.id} lastId={s?.lastEntryId} />
          <div className="home-row">
            <div className="jump">
              <div className="ch"><h3>Jump back in</h3><span className="sp" /><a href="#/pages">All pages →</a></div>
              <div className="recent">
                {recent.map(e => <RecentCard key={e.id} e={e} />)}
                {recent.length === 0 && <div className="muted small">No entries yet. Start one with “New entry”.</div>}
              </div>
            </div>
            <div className="card cov">
              <div className="ch"><h3>Notebook coverage</h3><span className="sp" /><span className="muted small">by design stage</span></div>
              {counts.map(c => (
                <div key={c.id} className="cov-row"><span className="cov-n">{c.label}</span><div className="cov-bar"><i style={{ width: `${(c.n / max) * 100}%`, background: c.color }} /></div><span className="cov-c">{c.n}</span></div>
              ))}
              {nbEntries.length > 0 && <div className="hint">⚑ {thin.label} is thin{thin.n ? ` (${thin.n} ${thin.n === 1 ? 'entry' : 'entries'})` : ''}. {thin.hint}</div>}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

function RecentCard({ e }: { e: Entry }) {
  const st = stageOf(e.stage)
  return (
    <button className="rc" onClick={() => openEntry(e.id)}>
      <PageThumb entry={e} />
      <div className="rc-t ell">{e.title}</div>
      <div className="rc-m"><StageTag stage={st} /><span className="muted small ell">{e.author.split(' ')[0]} · {fmtDate(e.date)}</span></div>
    </button>
  )
}
