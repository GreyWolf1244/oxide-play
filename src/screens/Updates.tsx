/* Uplink: Daniel's in-app updater for his sideloaded Android apps (same words as Ebb / Wisp).
   Settings → Updates card and the small "Incoming transmission" banner on Home. Android app only. */
import { Uplink, useUplink, isNative, type UplinkState } from '../lib/native'
import { Toggle } from '../components/ui'
import { go } from '../lib/router'

const ago = (t: number) => { const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago` }

/** The satellite dish + signal arcs (Uplink's glyph). */
function Dish({ live }: { live?: boolean }) {
  return (
    <svg className={`ul-dish ${live ? 'live' : ''}`} viewBox="0 0 32 32" width="34" height="34" aria-hidden>
      <path d="M7 13a9 9 0 0 0 12 12z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M13 19l5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><circle cx="19" cy="13" r="1.8" fill="currentColor" />
      <path className="a1" d="M22 10a4 4 0 0 1 0 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" transform="rotate(-45 19 13)" />
      <path className="a2" d="M24.5 7.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" transform="rotate(-45 19 13)" />
      <path d="M9 27h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

export function UpdatesCard() {
  const s = useUplink()
  if (!isNative) return null
  return (
    <section className="card set ul" data-testid="updates">
      <div className="row-h"><h3>Updates · {s?.name || 'Uplink'}</h3><span className="sp" />{s && <span className="muted small">Graphite {s.installedVersion}</span>}</div>
      <p className="muted small">New versions of Graphite, beamed straight in. No reinstalling, and your notebooks stay put.</p>
      {s ? <UplinkBody s={s} /> : <div className="muted small">Starting…</div>}
    </section>
  )
}

function UplinkBody({ s }: { s: UplinkState }) {
  const notes = s.notes || []
  const pct = s.kind === 'Downloading' && s.fraction != null && s.fraction >= 0 ? Math.round(s.fraction * 100) : null
  return (
    <>
      <div className={`ul-hero ${s.hasUpdate ? 'on' : ''}`}>
        <Dish live={s.busy || s.hasUpdate} />
        <div className="ul-t">
          <b>{s.hasUpdate && s.versionName ? `Graphite ${s.versionName}` : `Graphite ${s.installedVersion}`}</b>
          <span className="muted small" data-testid="uplink-status">{s.status}</span>
        </div>
      </div>
      {pct != null && <div className="ul-bar"><i style={{ width: pct + '%' }} /></div>}
      {s.hasUpdate && notes.length > 0 && (
        <div className="ul-notes"><div className="ilab">What's new</div><ul>{notes.map((n, i) => <li key={i}>{n}</li>)}</ul></div>
      )}
      <div className="chips" style={{ marginTop: 10 }}>
        <button className={`btn ${s.action === 'CHECK' ? '' : 'p'}`} disabled={s.action === 'NONE'} onClick={() => Uplink.primary()} data-testid="uplink-primary">{s.label}</button>
        <button className="btn" onClick={() => Uplink.open()}>Open Uplink</button>
      </div>
      <div className="irow" style={{ marginTop: 12 }}>
        <span><b style={{ fontWeight: 600 }}>Check automatically</b><br /><span className="muted small">When Graphite opens, at most once a day. Never downloads by itself.</span></span>
        <Toggle on={s.autoCheck} onChange={v => Uplink.setAutoCheck({ on: v })} label="Check automatically" />
      </div>
      <p className="muted small" style={{ marginTop: 10 }}>
        {s.lastCheckedAt ? `Last checked ${ago(s.lastCheckedAt)}. ` : ''}Every update is checked against Graphite's own signing key before it can install. Nothing installs without your OK.
      </p>
    </>
  )
}

/** Home: "Incoming transmission" when a new version is waiting, downloading or received. Nothing otherwise. */
export function UplinkBanner() {
  const s = useUplink()
  if (!s || !s.hasUpdate) return null
  const line = s.kind === 'Ready' ? `Graphite ${s.versionName} is received. Tap to install`
    : s.kind === 'Downloading' ? s.status
    : `Graphite ${s.versionName} is ready to download`
  return (
    <button className="ul-banner" onClick={() => go('settings?updates=1')} data-testid="uplink-banner">
      <Dish live />
      <span className="ul-t"><b>Incoming transmission</b><span className="small">{line}</span></span>
      <span className="ul-go">›</span>
    </button>
  )
}
