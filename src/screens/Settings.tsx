import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, uid } from '../db'
import { Topbar } from '../App'
import { useSettings, saveSetting } from '../lib/settings'
import { useHeroImages } from './Home'
import { resizeToWebp } from '../lib/assets'
import { exportBackup } from '../lib/backup'
import { removeDemo, seedDemo } from '../lib/seed'
import { bus } from '../lib/bus'
import { confirmBox, toast } from '../components/ui'
import { pickImages, isNative } from '../lib/native'
import { UpdatesCard } from './Updates'
import { useRoute } from '../lib/router'
import { useRef } from 'react'
import { useCloud, setName as setAccountName, setPassword, signOut, syncNow } from '../lib/cloud'
import { go } from '../lib/router'
import { ago } from '../lib/meta'

export default function SettingsScreen() {
  const s = useSettings()
  const cloudUser = useCloud().user
  const heroes = useHeroImages() || []
  const hasDemo = useLiveQuery(() => db.notebooks.toArray().then(n => n.some(x => x.demo)), [])
  const [name, setName] = useState('')
  const [team, setTeam] = useState('')
  const [usage, setUsage] = useState('')
  useEffect(() => { if (s) { setName(s.name); setTeam(s.team) } }, [s?.name, s?.team])
  useEffect(() => { navigator.storage?.estimate?.().then(e => setUsage(`${((e.usage || 0) / 1048576).toFixed(1)} MB used on this device`)) }, [])
  if (!s) return null
  const addHeroes = async () => {
    const files = await pickImages()
    const n = await db.heroes.count()
    for (let i = 0; i < files.length; i++) await db.heroes.put({ id: uid(), blob: await resizeToWebp(files[i], 1600), order: n + i, createdAt: Date.now() })
    if (files.length) toast(`Added ${files.length} image${files.length > 1 ? 's' : ''}`)
  }
  const backup = async () => {
    try {
      const r = await exportBackup()
      toast(isNative ? `Backup saved to ${r.where}` : 'Backup downloaded', r.share ? { label: 'Share', run: r.share } : undefined)
    } catch (e: any) { toast('Backup failed: ' + e.message) }
  }
  const removeHero = async (id: string, builtIn: boolean) => {
    if (heroes.length <= 1) return toast('Keep at least one image')
    if (builtIn) await saveSetting('hiddenHeroes', [...s.hiddenHeroes, id])
    else await db.heroes.delete(id)
  }
  return (
    <>
      <Topbar />
      <div className="scroll"><div className="page-pad settings">
        <h2 className="h2">Settings</h2>
        <UpdatesAnchor />
        <AccountCard />
        <section className="card set">
          <h3>You</h3>
          <div className="grid2">
            <div><label className="lbl">{cloudUser ? 'Your name (on your account)' : 'Name on the home screen'}</label><input className="field" value={name} onChange={e => setName(e.target.value)} onBlur={() => { if (!name.trim() || name.trim() === s.name) return; if (cloudUser) setAccountName(name).then(() => toast('Name updated')).catch((e: any) => toast(e.message)); else saveSetting('name', name.trim()) }} data-testid="set-name" /></div>
            <div><label className="lbl">Team number</label><input className="field" value={team} onChange={e => setTeam(e.target.value)} onBlur={() => saveSetting('team', team.trim())} /></div>
          </div>
        </section>
        <section className="card set">
          <div className="row-h"><h3>Home screen images</h3><span className="sp" /><button className="btn sm" onClick={addHeroes}>＋ Add images</button></div>
          <p className="muted small">A new one shows each time you open Graphite, and they crossfade slowly while you stay. Wide landscape photos work best.</p>
          <div className="herogrid">
            {heroes.map(h => (
              <div key={h.id} className="heroitem" style={{ backgroundImage: `url(${h.url})` }}>
                <button className="ib" title="Remove" onClick={() => removeHero(h.id, h.builtIn)}>✕</button>
              </div>
            ))}
          </div>
          {s.hiddenHeroes.length > 0 && <button className="btn sm" onClick={() => saveSetting('hiddenHeroes', [])}>Restore the original images</button>}
        </section>
        <section className="card set">
          <h3>Backup</h3>
          <p className="muted small">Everything lives {isNative ? 'in the app on this phone' : 'in this browser'} ({usage}). Download a backup file now and then, and keep it somewhere safe. A backup holds every notebook, image, template and preset.</p>
          <div className="chips"><button className="btn" onClick={backup} data-testid="backup">⬇ {isNative ? 'Save backup (.graphite)' : 'Download backup (.graphite)'}</button><button className="btn" onClick={() => bus.emit('import')}>⇪ Import backup…</button></div>
        </section>
        <section className="card set">
          <h3>Sample notebook</h3>
          {hasDemo ? (
            <><p className="muted small">The “Ridge · 2026–27” sample entries are still here.</p>
              <button className="btn" onClick={async () => { if (await confirmBox('Remove the sample notebook?', 'Sample entries are deleted. Anything you wrote yourself stays.', 'Remove')) { await removeDemo(); toast('Samples removed') } }}>Remove sample entries</button></>
          ) : (
            <><p className="muted small">No samples on this device.</p><button className="btn" onClick={async () => { await seedDemo(s.team, s.name); toast('Sample notebook added') }}>Add the sample notebook</button></>
          )}
        </section>
        <section className="card set danger-zone">
          <h3>Start over</h3>
          <p className="muted small">Erase everything Graphite saved in this browser. Download a backup first.</p>
          <button className="btn danger" onClick={async () => { if (await confirmBox('Erase everything?', 'All notebooks, images and settings on this device will be deleted. This cannot be undone.', 'Erase everything')) { await db.delete(); localStorage.clear(); location.hash = ''; location.reload() } }}>Erase all data</button>
        </section>
        <p className="muted small">Graphite {__APP_VERSION__}{isNative ? ' for Android' : ''} · {cloudUser ? 'synced notebooks are saved on this device and in your account' : 'data stays on this device'}</p>
      </div></div>
    </>
  )
}

/** Settings → Updates (Android app only); scrolled into view when opened from the Home banner. */
function UpdatesAnchor() {
  const r = useRoute()
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => { if (r.query.get('updates')) setTimeout(() => el.current?.scrollIntoView({ block: 'start' }), 50) }, [r.query.get('updates')])
  if (!isNative) return null
  return <div ref={el}><UpdatesCard /></div>
}

function AccountCard() {
  const c = useCloud()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!c.user) return (
    <section className="card set acct" data-testid="account-card">
      <h3>Account</h3>
      <p className="muted small">You’re using Graphite without an account, so notebooks stay on this device. Sign in or create an account to sync across devices and share notebooks with your team.</p>
      <button className="btn p" onClick={() => saveSetting('localMode', false)} data-testid="go-signin">Sign in or create an account</button>
    </section>
  )
  const changePw = async () => {
    if (pw.length < 8) return toast('Use at least 8 characters.')
    if (pw !== pw2) return toast('The two passwords don’t match.')
    setBusy(true)
    try { await setPassword(pw); setPw(''); setPw2(''); setOpen(false); toast('Password changed') } catch (e: any) { toast(e.message) } finally { setBusy(false) }
  }
  const out = async () => {
    if (!(await confirmBox('Sign out?', 'Synced and team notebooks are removed from this device (they stay in your account). Notebooks kept on this device only stay here.', 'Sign out', false))) return
    const unsent = await signOut()
    if (unsent) toast(`Signed out. ${unsent} change${unsent > 1 ? 's' : ''} couldn’t sync (offline).`)
    go('')
  }
  const team = c.teams.find(t => t.id === c.activeTeam)
  return (
    <section className="card set acct" data-testid="account-card">
      <div className="row-h"><h3>Account</h3><span className="sp" /><button className="btn sm" onClick={out} data-testid="sign-out">Sign out</button></div>
      <div className="acct-row"><div className="av">{(c.profile?.name || '?')[0].toUpperCase()}</div><div><b>{c.profile?.name}</b><div className="muted small" data-testid="account-email">{c.profile?.email || c.user.email}</div></div></div>
      <p className="muted small">{team ? <>Team: <a className="linkb" href="#/team">{team.name}{team.number ? ` · ${team.number}` : ''}</a>{c.teams.length > 1 ? ` (+${c.teams.length - 1} more)` : ''}</> : <>No team yet. <a className="linkb" href="#/team">Create or join one</a></>} · {c.sync === 'offline' ? 'offline, changes are saved here and sync when you’re back' : c.lastSync ? `synced ${ago(c.lastSync)}` : 'syncing'} <button className="linkb" onClick={() => syncNow().then(() => toast('Synced'))}>Sync now</button></p>
      {!open ? <button className="btn sm" onClick={() => setOpen(true)} data-testid="change-pw">Change password</button> : (
        <div className="grid2">
          <div><label className="lbl">New password</label><input className="field" type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} /></div>
          <div><label className="lbl">Confirm</label><input className="field" type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} onKeyDown={e => e.key === 'Enter' && changePw()} /></div>
          <div className="chips" style={{ marginTop: 10 }}><button className="btn p sm" disabled={busy} onClick={changePw}>Save password</button><button className="btn sm" onClick={() => setOpen(false)}>Cancel</button></div>
        </div>
      )}
    </section>
  )
}
