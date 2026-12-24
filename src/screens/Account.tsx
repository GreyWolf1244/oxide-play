import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, setKV } from '../db'
import { BUILTIN_HEROES } from './Home'
import { Topbar } from '../App'
import { go, useRoute } from '../lib/router'
import { Modal, confirmBox, toast, useIsPhone } from '../components/ui'
import { initials, ago } from '../lib/meta'
import {
  useCloud, signIn, signUp, sendReset, setPassword, endRecovery, inviteInfo, joinWithCode, createTeam, members, teamInvites,
  createInvite, regenerateLink, revokeInvite, setRole, removeMember, leaveTeam, deleteTeam, renameTeam, setActiveTeam,
  inviteLink, declineInvite, moveNotebook, loadTeams, type Member, type Role, type TeamInvite,
} from '../lib/cloud'

const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', admin: 'Admin', member: 'Member', viewer: 'Viewer' }
const ROLE_HINT: Record<Role, string> = { owner: 'Everything, including deleting the team', admin: 'Invite people and manage members', member: 'View and edit team notebooks', viewer: 'View only' }

/* ======================= sign in / sign up ======================= */

type Mode = 'signin' | 'signup' | 'forgot' | 'reset'

export function AuthScreen({ joinCode, onLocal }: { joinCode?: string; onLocal?: () => void }) {
  const c = useCloud()
  const [mode, setMode] = useState<Mode>(c.recovery ? 'reset' : joinCode ? 'signup' : 'signin')
  const [name, setNameV] = useState('')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')
  const [invite, setInvite] = useState<Awaited<ReturnType<typeof inviteInfo>>>(null)
  const hero = useMemo(() => BUILTIN_HEROES[Math.floor(Math.random() * BUILTIN_HEROES.length)].url, [])
  useEffect(() => { if (c.recovery) setMode('reset') }, [c.recovery])
  useEffect(() => { setErr(''); setNote('') }, [mode])
  useEffect(() => {
    if (!joinCode) return
    localStorage.setItem('graphite-join', joinCode)
    inviteInfo(joinCode).then(setInvite).catch(() => {})
  }, [joinCode])

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault(); setErr(''); setNote('')
    try {
      if (mode === 'signup') {
        if (!name.trim()) return setErr('Add your name. Teammates see it on entries.')
        if (pw.length < 8) return setErr('Use at least 8 characters for the password.')
        if (pw !== pw2) return setErr('The two passwords don’t match.')
        setBusy(true)
        const r = await signUp(name, email, pw)
        if (r === 'confirm') setNote('Check your email to confirm your account, then sign in.')
      } else if (mode === 'signin') {
        setBusy(true); await signIn(email, pw)
      } else if (mode === 'forgot') {
        if (!email.trim()) return setErr('Enter the email on your account.')
        setBusy(true); await sendReset(email)
        setNote('If there’s an account for that email, a reset link is on its way. Open it on this device.')
      } else if (mode === 'reset') {
        if (pw.length < 8) return setErr('Use at least 8 characters for the password.')
        if (pw !== pw2) return setErr('The two passwords don’t match.')
        setBusy(true); await setPassword(pw); toast('Password changed. You’re signed in.')
      }
    } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }

  const title = mode === 'signup' ? 'Create your account' : mode === 'signin' ? 'Welcome back' : mode === 'forgot' ? 'Reset your password' : 'Choose a new password'
  const sub = mode === 'signup' ? 'One account for every device, and notebooks your whole team can work in.'
    : mode === 'signin' ? 'Sign in to sync your notebooks and work with your team.'
      : mode === 'forgot' ? 'We’ll email you a link to set a new one.' : 'You’re almost back in.'
  return (
    <div className="auth" data-testid="auth">
      <div className="auth-bg" style={{ backgroundImage: `url(${hero})` }} />
      <div className="auth-shade" />
      <div className="auth-side">
        <div className="logo big"><div className="mk">G</div><span>Graphite</span></div>
        <div className="auth-tag">The engineering notebook<br />your whole team writes.</div>
      </div>
      <form className="auth-card" onSubmit={submit} noValidate>
        {invite && (
          <div className={`auth-inv ${invite.valid ? '' : 'bad'}`} data-testid="join-banner">
            {invite.valid ? <>You’re invited to join <b>{invite.team_name}</b>{invite.team_number ? ` · ${invite.team_number}` : ''}<span>as {ROLE_LABEL[invite.role].toLowerCase()} · create an account or sign in to join</span></> : <>{invite.reason}</>}
          </div>
        )}
        <h1>{title}</h1>
        <p className="muted">{sub}</p>
        {mode === 'signup' && <><label className="lbl">Your name</label><input className="field" autoComplete="name" placeholder="First and last name" value={name} onChange={e => setNameV(e.target.value)} data-testid="auth-name" autoFocus /></>}
        {mode !== 'reset' && <><label className="lbl">Email</label><input className="field" type="email" autoComplete="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} data-testid="auth-email" autoFocus={mode !== 'signup'} /></>}
        {mode !== 'forgot' && (
          <>
            <div className="auth-pwl"><label className="lbl">{mode === 'reset' ? 'New password' : 'Password'}</label>{mode === 'signin' && <button type="button" className="linkb" onClick={() => setMode('forgot')}>Forgot password?</button>}</div>
            <input className="field" type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={pw} onChange={e => setPw(e.target.value)} data-testid="auth-pw" />
          </>
        )}
        {(mode === 'signup' || mode === 'reset') && <><label className="lbl">Confirm password</label><input className="field" type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} data-testid="auth-pw2" /></>}
        {err && <div className="auth-err" role="alert">{err}</div>}
        {note && <div className="auth-note">{note}</div>}
        <button className="btn p lg" disabled={busy} data-testid="auth-submit">
          {busy ? 'One moment…' : mode === 'signup' ? (invite?.valid ? `Create account & join ${invite.team_name}` : 'Create account') : mode === 'signin' ? (invite?.valid ? 'Sign in & join' : 'Sign in') : mode === 'forgot' ? 'Email me a reset link' : 'Save password'}
        </button>
        <div className="auth-sw">
          {mode === 'signin' && <>New to Graphite? <button type="button" className="linkb" onClick={() => setMode('signup')} data-testid="to-signup">Create an account</button></>}
          {mode === 'signup' && <>Already have an account? <button type="button" className="linkb" onClick={() => setMode('signin')} data-testid="to-signin">Sign in</button></>}
          {mode === 'forgot' && <button type="button" className="linkb" onClick={() => setMode('signin')}>← Back to sign in</button>}
          {mode === 'reset' && <button type="button" className="linkb" onClick={() => { endRecovery(); go('') }}>Skip for now</button>}
        </div>
        {onLocal && mode !== 'reset' && (
          <div className="auth-local">
            <button type="button" className="btn" onClick={() => { localStorage.removeItem('graphite-join'); onLocal() }} data-testid="auth-local">Continue without an account</button>
            <span className="muted small">Notebooks stay on this device only, like before. You can sign in later from Settings.</span>
          </div>
        )}
      </form>
    </div>
  )
}

/* ======================= join link (signed in) ======================= */

export function JoinScreen({ code }: { code: string }) {
  const c = useCloud()
  const [info, setInfo] = useState<Awaited<ReturnType<typeof inviteInfo>>>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { inviteInfo(code).then(setInfo).catch(e => setErr(e.message)) }, [code])
  const already = info && c.teams.find(t => t.name === info.team_name && t.number === info.team_number)
  const join = async () => {
    setBusy(true); setErr('')
    try { await joinWithCode(code); toast(`You joined ${info?.team_name || 'the team'}`); go('team') } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <>
      <Topbar />
      <div className="scroll"><div className="page-pad">
        <div className="card join-card" data-testid="join-card">
          <div className="join-mk">{initials(info?.team_name || 'T')}</div>
          {!info && !err && <p className="muted">Checking the invite…</p>}
          {info && (info.valid ? <>
            <h2 className="h2">Join {info.team_name}</h2>
            <p className="muted">{info.team_number ? `Team ${info.team_number} · ` : ''}You’ll join as {ROLE_LABEL[info.role].toLowerCase()} ({ROLE_HINT[info.role].toLowerCase()}).</p>
            {already ? <button className="btn p" onClick={() => go('team')}>You’re already on this team → open it</button>
              : <button className="btn p" disabled={busy} onClick={join} data-testid="join-btn">{busy ? 'Joining…' : `Join ${info.team_name}`}</button>}
          </> : <><h2 className="h2">Can’t use this invite</h2><p className="muted">{info.reason}</p></>)}
          {err && <div className="auth-err">{err}</div>}
        </div>
      </div></div>
    </>
  )
}

/* ======================= first sign-in: what to do with local notebooks ======================= */

export function MigrateModal({ onClose }: { onClose: () => void }) {
  const c = useCloud()
  const local = useLiveQuery(() => db.notebooks.orderBy('order').toArray().then(n => n.filter(x => x.scope !== 'cloud')), []) || []
  const [dest, setDest] = useState<Record<string, string>>({})
  const writable = c.teams.filter(t => t.role !== 'viewer')
  const done = async () => {
    let n = 0
    for (const nb of local) { const d = dest[nb.id] ?? 'keep'; if (d !== 'keep') { await moveNotebook(nb.id, d); n++ } }
    await setKV('migrated:' + c.user!.id, true)
    if (n) toast(`${n} notebook${n > 1 ? 's' : ''} will sync to your account`)
    onClose()
  }
  return (
    <Modal title="Your notebooks on this device" onClose={done} width={560} footer={<button className="btn p" onClick={done} data-testid="migrate-done">Done</button>}>
      <p className="muted small" style={{ marginBottom: 10 }}>These notebooks are only on this device. Move them into your account to have them everywhere, or into a team so teammates can work in them too. You can change this later in each notebook’s settings.</p>
      <div className="mig">
        {local.map(nb => (
          <div key={nb.id} className="mig-row">
            <i style={{ color: nb.color }}>●</i><span className="ell">{nb.name}{nb.demo ? ' (sample)' : ''}</span>
            <select className="field" value={dest[nb.id] ?? 'keep'} onChange={e => setDest({ ...dest, [nb.id]: e.target.value })} data-testid="migrate-select">
              <option value="keep">Keep on this device only</option>
              <option value="personal">My account (personal, synced)</option>
              {writable.map(t => <option key={t.id} value={t.id}>Team: {t.name}</option>)}
            </select>
          </div>
        ))}
      </div>
    </Modal>
  )
}

/* ======================= pending email invites ======================= */

export function InviteBanner() {
  const c = useCloud()
  const [busy, setBusy] = useState('')
  if (!c.invites.length) return null
  return (
    <>
      {c.invites.map(i => (
        <div key={i.id} className="inv-banner" data-testid="invite-banner">
          <div className="join-mk sm">{initials(i.team_name)}</div>
          <div className="ul-t"><b>{i.invited_by || 'Someone'} invited you to {i.team_name}{i.team_number ? ` · ${i.team_number}` : ''}</b><span className="muted small">as {ROLE_LABEL[i.role].toLowerCase()} · expires {new Date(i.expires_at).toLocaleDateString()}</span></div>
          <span className="sp" />
          <button className="btn sm" disabled={!!busy} onClick={async () => { setBusy(i.id); try { await declineInvite(i.id) } finally { setBusy('') } }}>Decline</button>
          <button className="btn p sm" disabled={!!busy} onClick={async () => { setBusy(i.id); try { await joinWithCode(i.code); toast(`You joined ${i.team_name}`) } catch (e: any) { toast(e.message) } finally { setBusy('') } }}>Join</button>
        </div>
      ))}
    </>
  )
}

/* ======================= team page ======================= */

export function TeamScreen() {
  const c = useCloud()
  const route = useRoute()
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)
  const teamId = c.activeTeam
  const team = c.teams.find(t => t.id === teamId)
  useEffect(() => { if (route.query.get('new')) setCreating(true) }, [])
  if (!c.user) return <><Topbar /><div className="empty"><h2>Teams need an account</h2><p className="muted">Sign in or create an account to make a team and invite people.</p><button className="btn p" onClick={() => go('settings')}>Go to Settings → Account</button></div></>
  return (
    <>
      <Topbar>
        <button className="btn hide-m" onClick={() => setJoining(true)} data-testid="join-code-btn">Join with a code</button>
        <button className="btn p" onClick={() => setCreating(true)} data-testid="new-team">+ <span className="hide-m">New team</span><span className="show-m">Team</span></button>
      </Topbar>
      <div className="scroll"><div className="page-pad team-pg">
        <InviteBanner />
        {c.teams.length === 0 ? (
          <div className="card team-empty">
            <h2 className="h2">Work on notebooks together</h2>
            <p className="muted">Make a team for your robotics team, then invite teammates with a link or a short code. Everyone on the team can open and edit the team’s notebooks.</p>
            <div className="chips"><button className="btn p" onClick={() => setCreating(true)}>+ Create a team</button><button className="btn" onClick={() => setJoining(true)}>Join with a code</button></div>
          </div>
        ) : (
          <>
            {c.teams.length > 1 && (
              <div className="seg team-sw" data-testid="team-switch">{c.teams.map(t => <button key={t.id} className={t.id === teamId ? 'on' : ''} onClick={() => setActiveTeam(t.id)}>{t.name}</button>)}</div>
            )}
            {team && <TeamDetail key={team.id} teamId={team.id} />}
            <button className="btn show-m-b" onClick={() => setJoining(true)}>Join another team with a code</button>
          </>
        )}
      </div></div>
      {creating && <CreateTeam onClose={() => setCreating(false)} />}
      {joining && <JoinCode onClose={() => setJoining(false)} />}
    </>
  )
}

function CreateTeam({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('')
  const [num, setNum] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const go2 = async () => {
    if (!name.trim()) return setErr('Give the team a name.')
    setBusy(true); setErr('')
    try { await createTeam(name, num); toast(`Team “${name.trim()}” created`); onClose(); go('team') } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <Modal title="Create a team" onClose={onClose} width={440} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn p" disabled={busy} onClick={go2} data-testid="create-team">Create team</button></>}>
      <label className="lbl">Team name</label><input className="field" autoFocus placeholder="e.g. Ridge Robotics" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && go2()} data-testid="team-name" />
      <label className="lbl">Team number</label><input className="field" placeholder="e.g. 56721K" value={num} onChange={e => setNum(e.target.value.toUpperCase())} onKeyDown={e => e.key === 'Enter' && go2()} data-testid="team-number" />
      <p className="muted small" style={{ marginTop: 10 }}>You’ll be the owner. New notebooks you make go into this team; existing ones can be moved in from their settings.</p>
      {err && <div className="auth-err">{err}</div>}
    </Modal>
  )
}

function JoinCode({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const join = async () => {
    const m = code.trim().match(/([A-Z0-9]{6,12})\s*$/i)
    if (!m) return setErr('Paste the invite link or type the 8-letter code.')
    setBusy(true); setErr('')
    try { await joinWithCode(m[1]); toast('You joined the team'); onClose(); go('team') } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <Modal title="Join a team" onClose={onClose} width={420} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn p" disabled={busy} onClick={join} data-testid="join-code-go">Join</button></>}>
      <label className="lbl">Invite code or link</label>
      <input className="field mono" autoFocus placeholder="ABCD2345" value={code} onChange={e => setCode(e.target.value)} onKeyDown={e => e.key === 'Enter' && join()} data-testid="join-code" />
      {err && <div className="auth-err">{err}</div>}
    </Modal>
  )
}

function TeamDetail({ teamId }: { teamId: string }) {
  const c = useCloud()
  const phone = useIsPhone()
  const team = c.teams.find(t => t.id === teamId)!
  const me = c.user!.id
  const admin = team.role === 'owner' || team.role === 'admin'
  const [ms, setMs] = useState<Member[] | null>(null)
  const [invs, setInvs] = useState<TeamInvite[]>([])
  const [email, setEmail] = useState('')
  const [emailRole, setEmailRole] = useState<Role>('member')
  const [err, setErr] = useState('')
  const [editing, setEditing] = useState(false)
  const [tn, setTn] = useState(team.name)
  const [tnum, setTnum] = useState(team.number)
  const nbs = useLiveQuery(() => db.notebooks.toArray().then(n => n.filter(x => x.scope === 'cloud' && x.teamId === teamId)), [teamId]) || []
  const reload = async () => {
    try { setMs(await members(teamId)); if (admin) setInvs(await teamInvites(teamId)) } catch (e: any) { setErr(e.message) }
  }
  useEffect(() => { reload() }, [teamId, team.role])
  const link = invs.find(i => !i.email)
  const emailInvs = invs.filter(i => i.email)
  const copy = async (text: string, what: string) => { try { await navigator.clipboard.writeText(text); toast(`${what} copied`) } catch { toast(text) } }
  const act = async (f: () => Promise<any>, ok?: string) => { setErr(''); try { await f(); if (ok) toast(ok); await reload() } catch (e: any) { setErr(e.message); toast(e.message) } }
  const share = async () => {
    if (!link) return
    const text = `Join ${team.name}${team.number ? ` (${team.number})` : ''} on Graphite, our engineering notebook: ${inviteLink(link.code)}  (or enter code ${link.code})`
    if ((navigator as any).share && phone) { try { await (navigator as any).share({ title: 'Join my team on Graphite', text }); return } catch { /* cancelled */ } }
    copy(text, 'Invite message')
  }
  return (
    <>
      <div className="team-head">
        <div className="join-mk">{initials(team.name)}</div>
        <div className="team-ht">
          {editing ? (
            <div className="chips"><input className="field" style={{ width: 220 }} value={tn} onChange={e => setTn(e.target.value)} /><input className="field" style={{ width: 110 }} value={tnum} onChange={e => setTnum(e.target.value.toUpperCase())} /><button className="btn p sm" onClick={() => act(async () => { await renameTeam(teamId, tn, tnum); setEditing(false) }, 'Team updated')}>Save</button><button className="btn sm" onClick={() => setEditing(false)}>Cancel</button></div>
          ) : (
            <h2 className="h2" data-testid="team-title">{team.name}{team.number && <span className="team-num">{team.number}</span>}{admin && <button className="ib" title="Rename" onClick={() => setEditing(true)}>✎</button>}</h2>
          )}
          <div className="muted small">{ms ? `${ms.length} ${ms.length === 1 ? 'member' : 'members'}` : '…'} · {nbs.length} team {nbs.length === 1 ? 'notebook' : 'notebooks'} · you’re {ROLE_LABEL[team.role].toLowerCase()}</div>
        </div>
      </div>

      {admin && (
        <section className="card set" data-testid="invite-card">
          <h3>Invite people</h3>
          <p className="muted small">Anyone with the link or code can join as a member until it expires. Make a new link to turn the old one off.</p>
          {link ? (
            <div className="inv-link">
              <div className="inv-code" data-testid="invite-code">{link.code}</div>
              <input className="field mono" readOnly value={inviteLink(link.code)} onFocus={e => e.target.select()} data-testid="invite-link" />
              <div className="chips">
                <button className="btn p sm" onClick={share} data-testid="copy-link">{phone ? 'Share invite' : 'Copy invite'}</button>
                <button className="btn sm" onClick={() => copy(link.code, 'Code')}>Copy code</button>
                <button className="btn sm" onClick={() => act(() => regenerateLink(teamId), 'New link made; the old one no longer works')} data-testid="regen-link">New link</button>
                <button className="btn sm" onClick={() => act(() => revokeInvite(link.id), 'Link turned off')}>Turn off</button>
              </div>
              <div className="muted small">Expires {new Date(link.expires_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · used {link.uses} {link.uses === 1 ? 'time' : 'times'}</div>
            </div>
          ) : <button className="btn sm" onClick={() => act(() => regenerateLink(teamId), 'Invite link ready')} data-testid="make-link">Make an invite link</button>}
          <label className="lbl">Or invite by email</label>
          <div className="inv-email">
            <input className="field" type="email" placeholder="teammate@email.com" value={email} onChange={e => setEmail(e.target.value)} data-testid="invite-email" />
            <select className="field" value={emailRole} onChange={e => setEmailRole(e.target.value as Role)}>{(team.role === 'owner' ? ['member', 'viewer', 'admin'] : ['member', 'viewer']).map(r => <option key={r} value={r}>{ROLE_LABEL[r as Role]}</option>)}</select>
            <button className="btn" onClick={() => { if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setErr('Enter an email address.'); act(async () => { const inv = await createInvite(teamId, email.trim(), emailRole); setEmail(''); copy(`Join ${team.name} on Graphite: ${inviteLink(inv.code)}`, 'Invite link for them') }, '') }} data-testid="invite-email-go">Invite</button>
          </div>
          <p className="muted small">They’ll see the invite when they sign in or create an account with that email. Graphite doesn’t send the email itself, so the link is copied for you to send.</p>
          {emailInvs.length > 0 && (
            <div className="inv-list">
              {emailInvs.map(i => <div key={i.id} className="mem-row"><div className="av sm ghost">@</div><div className="mem-t"><b className="ell">{i.email}</b><span className="muted small">Pending · {ROLE_LABEL[i.role]} · expires {new Date(i.expires_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span></div><button className="btn sm" onClick={() => copy(inviteLink(i.code), 'Link')}>Copy link</button><button className="btn sm" onClick={() => act(() => revokeInvite(i.id), 'Invite cancelled')}>Cancel</button></div>)}
            </div>
          )}
        </section>
      )}

      <section className="card set" data-testid="members">
        <h3>Members</h3>
        {!ms && <p className="muted small">Loading…</p>}
        {ms?.map(m => {
          const self = m.user_id === me
          const canRole = !self && (team.role === 'owner' || (team.role === 'admin' && (m.role === 'member' || m.role === 'viewer')))
          const opts: Role[] = team.role === 'owner' ? ['owner', 'admin', 'member', 'viewer'] : ['member', 'viewer']
          return (
            <div key={m.user_id} className="mem-row" data-testid="member-row">
              <div className="av sm">{initials(m.name)}</div>
              <div className="mem-t"><b className="ell">{m.name}{self && <span className="muted"> (you)</span>}</b><span className="muted small ell">{admin || self ? m.email : `joined ${ago(new Date(m.joined_at).getTime())}`}</span></div>
              {canRole ? (
                <select className="field role-sel" value={m.role} onChange={e => act(() => setRole(teamId, m.user_id, e.target.value as Role), `${m.name} is now ${ROLE_LABEL[e.target.value as Role].toLowerCase()}`)} data-testid="role-select">
                  {opts.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                </select>
              ) : <span className={`role-pill r-${m.role}`}>{ROLE_LABEL[m.role]}</span>}
              {canRole && <button className="ib" title={`Remove ${m.name}`} onClick={async () => { if (await confirmBox(`Remove ${m.name}?`, 'They lose access to the team’s notebooks. Entries they wrote stay.', 'Remove')) act(() => removeMember(teamId, m.user_id), `${m.name} removed`) }} data-testid="remove-member">✕</button>}
            </div>
          )
        })}
        <p className="muted small" style={{ marginTop: 10 }}>Owners can do everything. Admins invite and manage members. Members view and edit team notebooks. Viewers can only read.</p>
      </section>

      <section className="card set">
        <h3>Team notebooks</h3>
        {nbs.length === 0 ? <p className="muted small">None yet. New notebooks go here while this team is selected, or move one in from its settings (⚙ Notebook settings → Stored in).</p>
          : <div className="chips">{nbs.map(n => <a key={n.id} className="chip nb-chip" href={'#/nb/' + n.id}><i style={{ color: n.color, fontStyle: 'normal' }}>●</i> {n.name}</a>)}</div>}
      </section>

      {err && <div className="auth-err">{err}</div>}
      <section className="card set danger-zone">
        <h3>Leave or delete</h3>
        <div className="chips">
          <button className="btn" onClick={async () => { if (await confirmBox(`Leave ${team.name}?`, 'Its notebooks are removed from your devices. You can rejoin with a new invite.', 'Leave team')) act(async () => { await leaveTeam(teamId); toast(`You left ${team.name}`) }) }} data-testid="leave-team">Leave team</button>
          {team.role === 'owner' && <button className="btn danger" onClick={async () => { if (await confirmBox(`Delete ${team.name}?`, 'The team and every team notebook are deleted for everyone. This can’t be undone.', 'Delete team')) act(async () => { await deleteTeam(teamId); await loadTeams(); toast('Team deleted') }) }} data-testid="delete-team">Delete team</button>}
        </div>
      </section>
    </>
  )
}
