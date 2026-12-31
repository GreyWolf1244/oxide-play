/**
 * Graphite cloud: Supabase accounts, teams, invites and notebook sync.
 *
 * Local-first: Dexie stays the source the UI reads. Notebooks with scope 'cloud' (personal when teamId is
 * empty, else shared with a team) are mirrored to the `items` table. Dexie hooks mark rows dirty, a debounced
 * push sends them through the push_items RPC (RLS applies), and pull/realtime bring others' changes in.
 * Entries are last-write-wins by updatedAt; whenever two versions collide the losing one is kept as a
 * version snapshot (Inspector → History), so nothing is lost.
 */
import { createClient, type RealtimeChannel, type Session, type User } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { db, getKV, setKV, uid, type Entry, type Notebook, type Section } from '../db'
import { bus } from './bus'
import { setRemoteFetch } from './assets'

export const SUPABASE_URL = 'https://ysybxhlsmilfhhdjgtbo.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_egyZtdlzZmDFADY34ob0qw_giJ7cjFC'
const BUCKET = 'graphite'

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'graphite-auth' },
})

export type Role = 'owner' | 'admin' | 'member' | 'viewer'
export interface Team { id: string; name: string; number: string; role: Role }
export interface Profile { id: string; name: string; email: string }
export interface Invite { id: string; code: string; team_id: string; team_name: string; team_number: string; role: Role; invited_by: string; expires_at: string }
export interface Member { user_id: string; role: Role; joined_at: string; name: string; email: string }
export interface TeamInvite { id: string; code: string; email: string | null; role: Role; expires_at: string; uses: number; created_at: string }
export type SyncStatus = 'off' | 'syncing' | 'idle' | 'offline' | 'error'

interface CloudState {
  ready: boolean
  user: User | null
  profile: Profile | null
  teams: Team[]
  activeTeam: string | null
  invites: Invite[]
  sync: SyncStatus
  lastSync: number
  recovery: boolean
  /** entryId → names of teammates who have it open */
  presence: Record<string, { uid: string; name: string }[]>
}
let state: CloudState = { ready: false, user: null, profile: null, teams: [], activeTeam: null, invites: [], sync: 'off', lastSync: 0, recovery: false, presence: {} }
const listeners = new Set<() => void>()
function set(p: Partial<CloudState>) { state = { ...state, ...p }; listeners.forEach(f => f()) }
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const cloud = () => state
export function useCloud() { return useSyncExternalStore(subscribe, () => state) }

export const roleIn = (teamId?: string | null) => (teamId ? state.teams.find(t => t.id === teamId)?.role : undefined)
/** Can the signed-in user change this notebook? (team viewers can't) */
export function canEdit(nb?: Notebook | null) {
  if (!nb || nb.scope !== 'cloud' || !nb.teamId) return true
  const r = roleIn(nb.teamId)
  return !!r && r !== 'viewer'
}
export const teamName = (id?: string | null) => state.teams.find(t => t.id === id)?.name || ''

function errMsg(e: any): string {
  const m = e?.message || String(e)
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Can’t reach the server. Check your connection.'
  if (/Invalid login credentials/i.test(m)) return 'That email and password don’t match an account.'
  if (/User already registered/i.test(m)) return 'There’s already an account with that email. Sign in instead.'
  if (/Password should be at least/i.test(m)) return 'Use at least 6 characters for the password.'
  if (/rate limit/i.test(m)) return 'Too many tries. Wait a minute and try again.'
  if (/Unable to validate email|invalid format/i.test(m)) return 'That doesn’t look like an email address.'
  return m
}
async function call<T = any>(p: PromiseLike<{ data: any; error: any }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(errMsg(error))
  return (data ?? []) as T
}

/* ================= auth ================= */

export async function signUp(name: string, email: string, password: string) {
  const { data, error } = await sb.auth.signUp({ email: email.trim(), password, options: { data: { name: name.trim() }, emailRedirectTo: appUrl() } })
  if (error) throw new Error(errMsg(error))
  if (!data.session) return 'confirm' as const
  return 'ok' as const
}
export async function signIn(email: string, password: string) {
  const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw new Error(errMsg(error))
}
export async function sendReset(email: string) {
  const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: appUrl() })
  if (error) throw new Error(errMsg(error))
}
export async function setPassword(password: string) {
  const { error } = await sb.auth.updateUser({ password })
  if (error) throw new Error(errMsg(error))
  set({ recovery: false })
}
export async function setName(name: string) {
  const n = name.trim(); if (!n || !state.user) return
  await call(sb.from('profiles').update({ name: n }).eq('id', state.user.id))
  await sb.auth.updateUser({ data: { name: n } })
  await setKV('name', n)
  set({ profile: state.profile ? { ...state.profile, name: n } : state.profile })
}
const HOSTED = 'https://greywolf1244.github.io/oxide-play/graphite/'
function appUrl() {
  // web: this page; Android app (https://localhost, no port): the hosted site, since email links open in a browser
  const native = location.hostname === 'localhost' && !location.port
  return native ? HOSTED : location.origin + location.pathname
}
export function endRecovery() { set({ recovery: false }) }

/** Sign out: send anything unsynced, then remove synced notebooks from this device (they stay in the account). */
export async function signOut() {
  try { await Promise.race([pushNow(), new Promise(r => setTimeout(r, 4000))]) } catch { /* offline: kept below */ }
  const unsent = dirty.size
  stopSync()
  try { await dropCloudData() } catch (e) { console.warn('Graphite: could not clear synced notebooks', e) }
  await sb.auth.signOut().catch(() => {})
  await setKV('localMode', false)
  return unsent
}
async function dropCloudData(onlyTeams?: string[]) {
  const nbs = (await db.notebooks.toArray()).filter(n => n.scope === 'cloud' && (!onlyTeams || (n.teamId && onlyTeams.includes(n.teamId))))
  if (!nbs.length && onlyTeams) return
  const ids = nbs.map(n => n.id)
  await db.transaction('rw', [db.notebooks, db.sections, db.entries, db.syncmeta, db.kv], async () => {
    const secs = await db.sections.where('notebookId').anyOf(ids).primaryKeys()
    const es = await db.entries.where('notebookId').anyOf(ids).primaryKeys()
    await db.notebooks.bulkDelete(ids); await db.sections.bulkDelete(secs); await db.entries.bulkDelete(es)
    if (!onlyTeams) {
      await db.syncmeta.clear()
      // forget pull cursors so the next sign-in fetches everything again
      const ks = (await db.kv.toCollection().primaryKeys()).filter(k => k.startsWith('cursor:') || k.startsWith('knownTeams:'))
      await db.kv.bulkDelete(ks)
    }
    else await db.syncmeta.bulkDelete([...ids.map(i => 'notebooks:' + i), ...secs.map(i => 'sections:' + i), ...es.map(i => 'entries:' + i)])
  })
  dirty.clear()
}

let initd = false
export async function initCloud() {
  if (initd) return; initd = true
  setRemoteFetch(id => (state.user ? fetchAsset(id) : Promise.resolve(false)))
  sb.auth.onAuthStateChange((ev, session) => {
    if (ev === 'PASSWORD_RECOVERY') set({ recovery: true })
    setTimeout(() => onSession(session), 0) // never await Supabase inside this callback
  })
  const { data } = await sb.auth.getSession().catch(() => ({ data: { session: null } }))
  await onSession(data.session)
  set({ ready: true })
  // clean the ?code= left by email links
  if (/[?&]code=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash)
}

let sessionUser = ''
async function onSession(session: Session | null) {
  const u = session?.user || null
  if ((u?.id || '') === sessionUser) { if (u) set({ user: u }); return }
  sessionUser = u?.id || ''
  if (!u) { stopSync(); set({ user: null, profile: null, teams: [], activeTeam: null, invites: [], sync: 'off', presence: {} }); return }
  // another account signed in on this device: drop the previous account's synced copies first
  const prev = await getKV<string>('cloudUser', '')
  if (prev && prev !== u.id) await dropCloudData()
  await setKV('cloudUser', u.id)
  await loadProfile(u)
  set({ user: u })
  await loadTeams()
  await loadInvites()
  startSync()
  const code = localStorage.getItem('graphite-join')
  if (code) {
    localStorage.removeItem('graphite-join')
    try { const t = await joinWithCode(code); bus.emit('joined-team', t) } catch (e: any) { bus.emit('join-error', e.message) }
  }
}

async function loadProfile(u: User) {
  let p: Profile | null = null
  try { p = await call<Profile | null>(sb.from('profiles').select('id,name,email').eq('id', u.id).maybeSingle()); if (Array.isArray(p)) p = null } catch { /* offline */ }
  if (!p) p = { id: u.id, name: (u.user_metadata?.name as string) || (u.email || '').split('@')[0], email: u.email || '' }
  set({ profile: p })
  if (p.name) await setKV('name', p.name)
}

export async function loadTeams() {
  if (!state.user) return
  let rows: any[] = []
  try { rows = await call(sb.from('team_members').select('role, teams(id,name,number)').eq('user_id', state.user.id)) } catch { return }
  const teams: Team[] = rows.filter(r => r.teams).map(r => ({ id: r.teams.id, name: r.teams.name, number: r.teams.number, role: r.role }))
  teams.sort((a, b) => a.name.localeCompare(b.name))
  let active = state.activeTeam || (await getKV<string>('activeTeam:' + state.user.id, ''))
  if (!teams.find(t => t.id === active)) active = teams[0]?.id || ''
  set({ teams, activeTeam: active || null })
  // teams I'm no longer on: remove their notebooks from this device
  const gone = (await db.notebooks.toArray()).filter(n => n.scope === 'cloud' && n.teamId && !teams.find(t => t.id === n.teamId)).map(n => n.teamId!)
  if (gone.length && state.sync !== 'off') await dropCloudData([...new Set(gone)])
  // teams this device hasn't synced yet (just joined, or older than the pull cursor): fetch their full history
  const kk = 'knownTeams:' + state.user.id
  const known = await getKV<string[]>(kk, [])
  const fresh = teams.filter(t => !known.includes(t.id))
  if (state.sync !== 'off') {
    if (fresh.length || known.length !== teams.length) await setKV(kk, teams.map(t => t.id))
    for (const t of fresh) pullAll(t.id).catch(() => {})
  }
  joinPresence()
}
export async function setActiveTeam(id: string) {
  set({ activeTeam: id })
  if (state.user) await setKV('activeTeam:' + state.user.id, id)
}
export async function loadInvites() {
  if (!state.user) return
  try { set({ invites: await call(sb.rpc('my_invites')) || [] }) } catch { /* offline */ }
}

/* ================= teams ================= */

export async function createTeam(name: string, number: string) {
  const id: string = await call(sb.rpc('create_team', { p_name: name, p_number: number }))
  await loadTeams(); await setActiveTeam(id)
  return id
}
export async function renameTeam(id: string, name: string, number: string) {
  await call(sb.from('teams').update({ name: name.trim(), number: number.trim().toUpperCase() }).eq('id', id)); await loadTeams()
}
export async function deleteTeam(id: string) {
  await call(sb.rpc('delete_team', { p_team: id })); await dropCloudData([id]); await loadTeams()
}
export async function members(teamId: string): Promise<Member[]> {
  const ms: any[] = await call(sb.from('team_members').select('user_id, role, joined_at').eq('team_id', teamId))
  const ps: any[] = ms.length ? await call(sb.from('profiles').select('id,name,email').in('id', ms.map(m => m.user_id))) : []
  const order = { owner: 0, admin: 1, member: 2, viewer: 3 }
  return ms.map(m => { const p = ps.find(x => x.id === m.user_id); return { ...m, name: p?.name || 'Member', email: p?.email || '' } })
    .sort((a, b) => order[a.role as Role] - order[b.role as Role] || a.name.localeCompare(b.name))
}
export async function teamInvites(teamId: string): Promise<TeamInvite[]> {
  return await call(sb.from('team_invites').select('id,code,email,role,expires_at,uses,created_at').eq('team_id', teamId).eq('revoked', false).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }))
}
export const createInvite = (teamId: string, email: string | null, role: Role = 'member', days = 7) =>
  call<TeamInvite>(sb.rpc('create_invite', { p_team: teamId, p_email: email, p_role: role, p_days: days }))
export const regenerateLink = (teamId: string, role: Role = 'member', days = 7) => call<TeamInvite>(sb.rpc('regenerate_link', { p_team: teamId, p_role: role, p_days: days }))
export const revokeInvite = (id: string) => call(sb.rpc('revoke_invite', { p_invite: id }))
export async function setRole(teamId: string, userId: string, role: Role) { await call(sb.rpc('set_member_role', { p_team: teamId, p_user: userId, p_role: role })); if (userId === state.user?.id) await loadTeams() }
export const removeMember = (teamId: string, userId: string) => call(sb.rpc('remove_member', { p_team: teamId, p_user: userId }))
export async function leaveTeam(teamId: string) { await call(sb.rpc('remove_member', { p_team: teamId, p_user: state.user!.id })); await dropCloudData([teamId]); await loadTeams() }
export async function inviteInfo(code: string): Promise<{ team_name: string; team_number: string; role: Role; valid: boolean; reason: string } | null> {
  const rows: any[] = await call(sb.rpc('invite_info', { p_code: code }))
  return rows?.[0] || null
}
export async function joinWithCode(code: string): Promise<string> {
  const id: string = await call(sb.rpc('join_with_code', { p_code: code.trim().toUpperCase() }))
  await loadTeams(); await setActiveTeam(id); await loadInvites()
  await pullAll(id)
  return id
}
export async function declineInvite(id: string) { await call(sb.rpc('decline_invite', { p_invite: id })); await loadInvites() }
export const inviteLink = (code: string) => `${appUrl().replace(/[?#].*$/, '')}#/join/${code}`

/** Where a new notebook goes when signed in: the active team (if I can write there), else my personal space. */
export function defaultScope(): Partial<Notebook> {
  if (!state.user) return { scope: 'local' }
  const t = state.teams.find(t => t.id === state.activeTeam)
  if (t && t.role !== 'viewer') return { scope: 'cloud', teamId: t.id, ownerId: state.user.id }
  return { scope: 'cloud', teamId: null, ownerId: state.user.id }
}
/** Move a notebook (and everything in it) to: 'personal' (synced to the account) or a team id. */
export async function moveNotebook(nbId: string, to: 'personal' | string) {
  if (!state.user) return
  await db.notebooks.update(nbId, { scope: 'cloud', teamId: to === 'personal' ? null : to, ownerId: state.user.id })
  fullScan = true; schedulePush(50)
}

/* ================= sync ================= */

type T = 'notebooks' | 'sections' | 'entries'
const KIND: Record<T, string> = { notebooks: 'notebook', sections: 'section', entries: 'entry' }
const TABLE: Record<string, T> = { notebook: 'notebooks', section: 'sections', entry: 'entries' }
const LOCAL_ONLY: Record<T, string[]> = { notebooks: ['scope', 'teamId', 'ownerId'], sections: ['collapsed'], entries: ['pageCount'] }

const dirty = new Set<string>()
let fullScan = true
let pushTimer = 0, pullTimer = 0, pollTimer = 0
let pushing: Promise<void> | null = null, pushAgain = false
let pulling: Promise<void> | null = null, pullAgain = false
let channel: RealtimeChannel | null = null
let presence: RealtimeChannel[] = []
let hooked = false
let editing: string | null = null

function stable(v: any): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null'
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']'
  return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'
}
function hash(data: any, team: string | null | undefined) {
  const s = stable(data) + '|' + (team || '')
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return (h >>> 0).toString(36) + '.' + s.length
}
function toRemote(t: T, row: any) {
  const o: any = {}
  for (const k of Object.keys(row)) if (!LOCAL_ONLY[t].includes(k)) o[k] = row[k]
  return o
}
/** Every image an entry uses: figure blocks (attrs.assetId) and images traced inside design scenes (any nested assetId). */
function assetIds(doc: any, out = new Set<string>()) {
  if (!doc || typeof doc !== 'object') return out
  if (Array.isArray(doc)) { for (const c of doc) assetIds(c, out); return out }
  if (typeof doc.assetId === 'string' && doc.assetId) out.add(doc.assetId)
  for (const k of Object.keys(doc)) { const v = doc[k]; if (v && typeof v === 'object') assetIds(v, out) }
  return out
}

function hook() {
  if (hooked) return; hooked = true
  for (const t of ['notebooks', 'sections', 'entries'] as T[]) {
    const tbl: any = (db as any)[t]
    tbl.hook('creating', (_pk: any, obj: any) => { mark(t, obj.id) })
    tbl.hook('updating', (mods: any, pk: any) => {
      if (t === 'notebooks' && ('teamId' in mods || 'scope' in mods)) fullScan = true
      mark(t, pk)
    })
    tbl.hook('deleting', (pk: any) => { mark(t, pk) })
  }
}
function mark(t: T, id: string) {
  if (state.sync === 'off') return
  dirty.add(t + ':' + id)
  if (state.sync === 'idle') set({ sync: 'syncing' })
  schedulePush()
}
function schedulePush(ms = 1200) { clearTimeout(pushTimer); pushTimer = window.setTimeout(() => { pushNow().catch(() => {}) }, ms) }
function schedulePull(ms = 400) { clearTimeout(pullTimer); pullTimer = window.setTimeout(() => { pullNow().catch(() => {}) }, ms) }
const onOnline = () => { schedulePull(100); schedulePush(300) }
const onVisible = () => { if (document.visibilityState === 'visible') schedulePull(100) }

function startSync() {
  hook()
  set({ sync: 'syncing' })
  fullScan = true
  window.addEventListener('online', onOnline)
  document.addEventListener('visibilitychange', onVisible)
  clearInterval(pollTimer); pollTimer = window.setInterval(() => { pullNow().catch(() => {}); if (dirty.size || fullScan) pushNow().catch(() => {}) }, 45000)
  channel?.unsubscribe()
  channel = sb.channel('graphite-items')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, (p: any) => {
      if (p.new?.updated_by && p.new.updated_by === state.user?.id) return
      schedulePull(250)
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'team_members' }, () => { loadTeams() })
    .subscribe()
  joinPresence()
  ;(async () => { await pullNow().catch(() => {}); await pushNow().catch(() => {}) })()
}
function stopSync() {
  clearTimeout(pushTimer); clearTimeout(pullTimer); clearInterval(pollTimer)
  window.removeEventListener('online', onOnline)
  document.removeEventListener('visibilitychange', onVisible)
  channel?.unsubscribe(); channel = null
  presence.forEach(c => c.unsubscribe()); presence = []
  set({ sync: 'off', presence: {} })
}

export async function syncNow() { await pushNow(); await pullNow() }

export function pushNow(): Promise<void> {
  if (pushing) { pushAgain = true; return pushing }
  pushing = (async () => {
    try { do { pushAgain = false; await pushOnce() } while (pushAgain) }
    finally { pushing = null }
  })()
  return pushing
}

async function candidateKeys(): Promise<string[]> {
  const nbs = (await db.notebooks.toArray()).filter(n => n.scope === 'cloud')
  const ids = nbs.map(n => n.id)
  const secs = await db.sections.where('notebookId').anyOf(ids).primaryKeys()
  const es = await db.entries.where('notebookId').anyOf(ids).primaryKeys()
  const metas = (await db.syncmeta.toCollection().primaryKeys()).filter(k => !k.startsWith('assets:'))
  return [...new Set([...ids.map(i => 'notebooks:' + i), ...secs.map(i => 'sections:' + i), ...es.map(i => 'entries:' + i), ...metas])]
}

async function pushOnce() {
  if (!state.user || state.sync === 'off') return
  const keys = fullScan ? await candidateKeys() : [...dirty]
  const wasFull = fullScan
  fullScan = false; dirty.clear()
  if (!keys.length) { if (state.sync === 'syncing') set({ sync: 'idle', lastSync: Date.now() }); return }
  set({ sync: 'syncing' })
  const nbs = new Map((await db.notebooks.toArray()).filter(n => n.scope === 'cloud').map(n => [n.id, n]))
  const rows: any[] = [], hashes = new Map<string, string>(), assets = new Map<string, Notebook>()
  for (const key of keys) {
    const [t, id] = key.split(':') as [T, string]
    const local: any = await (db as any)[t].get(id)
    const meta = await db.syncmeta.get(key)
    if (!local) {
      if (meta && meta.hash !== 'deleted') { rows.push({ id, kind: KIND[t], team_id: null, notebook_id: null, data: null, deleted: true, base: meta.at }); hashes.set(key, 'deleted') }
      continue
    }
    const nbId = t === 'notebooks' ? id : local.notebookId
    const nb = nbs.get(nbId); if (!nb) continue
    const data = toRemote(t, local)
    const h = hash(data, nb.teamId)
    if (meta && meta.hash === h) continue
    rows.push({ id, kind: KIND[t], team_id: nb.teamId || null, notebook_id: nbId, data, deleted: !!local.deleted, base: meta?.at || null })
    hashes.set(key, h)
    if (t === 'entries') for (const a of assetIds(local.doc)) assets.set(a, nb)
  }
  try {
    // images first, so an entry never arrives before the pictures it shows
    for (const [aid, nb] of assets) await pushAsset(aid, nb)
    const order = { notebook: 0, section: 1, entry: 2 } as any
    rows.sort((a, b) => order[a.kind] - order[b.kind])
    for (let i = 0; i < rows.length; i += 40) {
      const chunk = rows.slice(i, i + 40)
      const res: any[] = await call(sb.rpc('push_items', { p_rows: chunk }))
      for (const r of res) {
        const row = chunk.find(x => x.id === r.id); const key = TABLE[row.kind] + ':' + r.id
        if (r.status === 'ok' || r.status === 'gone') {
          if (row.deleted && !row.data) await db.syncmeta.delete(key)
          else await db.syncmeta.put({ key, hash: hashes.get(key)!, at: r.updated_at })
          if (r.prev && row.kind === 'entry' && r.prev.doc) {
            await db.snapshots.put({ id: uid(), entryId: r.id, at: Date.now(), title: r.prev.title || 'Entry', doc: r.prev.doc, reason: `${r.prev_by || 'A teammate'}’s version (yours replaced it)` })
            bus.emit('conflict', r.id, r.prev_by)
          }
        } else if (r.status === 'denied') {
          await refetch(key, row)
        }
      }
    }
    set({ sync: 'idle', lastSync: Date.now() })
  } catch (e: any) {
    // keep the work for the next try
    for (const k of hashes.keys()) dirty.add(k)
    if (wasFull) fullScan = true
    set({ sync: /reach the server/.test(errMsg(e)) || !navigator.onLine ? 'offline' : 'error' })
    schedulePush(15000)
  }
}

/** The server refused a change (e.g. view-only member): put this device back to the server's version. */
async function refetch(key: string, row: any) {
  const { data } = await sb.from('items').select('*').eq('id', row.id).maybeSingle()
  if (data) { await applyRemote([data], true) }
  else await db.syncmeta.put({ key, hash: 'denied', at: null })
  bus.emit('sync-denied', row.kind)
}

async function pushAsset(aid: string, nb: Notebook) {
  const key = 'assets:' + aid
  const meta = await db.syncmeta.get(key)
  const team = nb.teamId || ''
  if (meta && meta.hash === 'up:' + team) return
  const a = await db.assets.get(aid); if (!a) return
  const path = meta?.path || `${state.user!.id}/${aid}`
  if (!meta?.path) {
    const { error } = await sb.storage.from(BUCKET).upload(path, a.blob, { contentType: a.type || 'image/jpeg', upsert: false })
    if (error && !/exists|Duplicate/i.test(error.message)) throw error
  }
  const res: any[] = await call(sb.rpc('push_items', { p_rows: [{ id: aid, kind: 'asset', team_id: nb.teamId || null, notebook_id: nb.id, data: { type: a.type, name: a.name, w: a.w, h: a.h, path }, deleted: false, base: meta?.at || null }] }))
  if (res[0]?.status === 'ok') await db.syncmeta.put({ key, hash: 'up:' + team, at: res[0].updated_at, path })
}

export function pullNow(): Promise<void> {
  if (pulling) { pullAgain = true; return pulling }
  pulling = (async () => {
    try { do { pullAgain = false; await pullOnce() } while (pullAgain) }
    finally { pulling = null }
  })()
  return pulling
}

async function pullOnce(teamId?: string) {
  if (!state.user || state.sync === 'off') return
  const ck = 'cursor:' + state.user.id + (teamId ? ':' + teamId : '')
  let since = teamId ? '1970-01-01T00:00:00Z' : await getKV<string>(ck, '1970-01-01T00:00:00Z')
  try {
    for (let guard = 0; guard < 200; guard++) {
      const from = new Date(new Date(since).getTime() - 5000).toISOString()
      let q = sb.from('items').select('*').gte('updated_at', from).order('updated_at').limit(400)
      if (teamId) q = q.eq('team_id', teamId)
      const rows: any[] = await call(q)
      await applyRemote(rows)
      const last = rows.length ? rows[rows.length - 1].updated_at : since
      if (rows.length < 400 || last === since) { since = last; break }
      since = last
    }
    if (!teamId) await setKV(ck, since)
    if (!pushing) set({ sync: 'idle', lastSync: Date.now() })
  } catch (e: any) {
    set({ sync: /reach the server/.test(errMsg(e)) || !navigator.onLine ? 'offline' : 'error' })
  }
}
const pullAll = (teamId: string) => pullOnce(teamId)

async function applyRemote(rows: any[], force = false) {
  const touched: string[] = []
  const needAssets: any[] = []
  for (const row of rows) {
    if (row.kind === 'asset') {
      const key = 'assets:' + row.id
      const meta = await db.syncmeta.get(key)
      if (!meta || meta.at !== row.updated_at) await db.syncmeta.put({ key, hash: meta?.hash?.startsWith('up:') ? meta.hash : 'remote', at: row.updated_at, path: row.data?.path })
      if (!(await db.assets.get(row.id)) && row.data?.path) needAssets.push(row)
      continue
    }
    const t = TABLE[row.kind]; if (!t) continue
    const key = t + ':' + row.id
    const meta = await db.syncmeta.get(key)
    if (!force && meta && meta.at === row.updated_at) continue
    const tbl: any = (db as any)[t]
    const local: any = await tbl.get(row.id)
    const h = hash(row.data, row.team_id)
    if (t === 'notebooks') {
      if (row.deleted) {
        if (local) {
          const secs = await db.sections.where('notebookId').equals(row.id).primaryKeys()
          const es = await db.entries.where('notebookId').equals(row.id).primaryKeys()
          await db.transaction('rw', [db.notebooks, db.sections, db.entries, db.syncmeta], async () => {
            await db.sections.bulkDelete(secs); await db.entries.bulkDelete(es); await db.notebooks.delete(row.id)
            await db.syncmeta.bulkDelete([key, ...secs.map(i => 'sections:' + i), ...es.map(i => 'entries:' + i)])
          })
        } else await db.syncmeta.delete(key)
        continue
      }
      await db.transaction('rw', [db.notebooks, db.syncmeta], async () => {
        await db.notebooks.put({ ...row.data, id: row.id, scope: 'cloud', teamId: row.team_id, ownerId: row.owner_id })
        await db.syncmeta.put({ key, hash: h, at: row.updated_at })
      })
      continue
    }
    if (t === 'sections') {
      await db.transaction('rw', [db.sections, db.syncmeta], async () => {
        if (row.deleted) { await db.sections.delete(row.id); await db.syncmeta.delete(key); return }
        await db.sections.put({ ...row.data, id: row.id, collapsed: local?.collapsed } as Section)
        await db.syncmeta.put({ key, hash: h, at: row.updated_at })
      })
      continue
    }
    // entries
    const incoming: Entry = { ...row.data, id: row.id, pageCount: local?.pageCount || row.data.pageCount || 1 }
    if (row.deleted) incoming.deleted = true
    const localDirty = !!local && !force && (dirty.has(key) || (!!meta && hash(toRemote('entries', local), row.team_id) !== meta.hash && meta.hash !== 'denied'))
    if (localDirty && local) {
      const remoteNewer = (row.data.updatedAt || 0) > (local.updatedAt || 0)
      if (remoteNewer) {
        await db.snapshots.put({ id: uid(), entryId: row.id, at: Date.now(), title: local.title, doc: local.doc, reason: 'Your version (a newer edit came in)' })
        await db.transaction('rw', [db.entries, db.syncmeta], async () => {
          await db.entries.put(incoming); await db.syncmeta.put({ key, hash: h, at: row.updated_at })
        })
        dirty.delete(key)
        touched.push(row.id)
        bus.emit('conflict', row.id, '')
      } else {
        // ours is newer: keep it (it will be pushed), keep theirs as a version
        if (!row.deleted && row.data?.doc) await db.snapshots.put({ id: uid(), entryId: row.id, at: Date.now(), title: row.data.title, doc: row.data.doc, reason: 'A teammate’s version (yours is newer)' })
        await db.syncmeta.put({ key, hash: meta?.hash || 'stale', at: row.updated_at })
        dirty.add(key); schedulePush(500)
      }
      continue
    }
    await db.transaction('rw', [db.entries, db.syncmeta], async () => {
      await db.entries.put(incoming)
      await db.syncmeta.put({ key, hash: h, at: row.updated_at })
    })
    touched.push(row.id)
  }
  for (const id of touched) bus.emit('remote-entry', id)
  for (const a of needAssets) fetchAsset(a.id, a.data).catch(() => {})
}

const fetching = new Map<string, Promise<boolean>>()
/** Download a synced image into this device's store. */
export function fetchAsset(id: string, meta?: { path: string; type?: string; name?: string; w?: number; h?: number }): Promise<boolean> {
  let p = fetching.get(id)
  if (p) return p
  p = (async () => {
    if (await db.assets.get(id)) return true
    let m = meta
    if (!m) { const sm = await db.syncmeta.get('assets:' + id); if (sm?.path) m = { path: sm.path } }
    if (!m) {
      if (!state.user) return false
      const { data } = await sb.from('items').select('data').eq('id', id).maybeSingle(); if (!data) return false
      m = data.data
    }
    const { data: blob, error } = await sb.storage.from(BUCKET).download(m!.path)
    if (error || !blob) return false
    await db.assets.put({ id, blob, type: m!.type || blob.type, name: m!.name || 'image', w: m!.w || 800, h: m!.h || 600 })
    await db.syncmeta.put({ key: 'assets:' + id, hash: 'remote', at: null, path: m!.path })
    bus.emit('asset-ready', id)
    return true
  })().finally(() => fetching.delete(id))
  fetching.set(id, p)
  return p
}

/* ================= presence ================= */

function joinPresence() {
  presence.forEach(c => c.unsubscribe()); presence = []
  if (!state.user || state.sync === 'off') return
  const me = state.user.id
  for (const t of state.teams) {
    const ch = sb.channel('graphite-presence-' + t.id, { config: { presence: { key: me } } })
    ch.on('presence', { event: 'sync' }, () => {
      const all: CloudState['presence'] = {}
      for (const c of presence) {
        const st = c.presenceState() as any
        for (const k of Object.keys(st)) for (const p of st[k]) {
          if (p.uid === me || !p.entry) continue
          ;(all[p.entry] ||= []).find(x => x.uid === p.uid) || all[p.entry].push({ uid: p.uid, name: p.name })
        }
      }
      set({ presence: all })
    })
    ch.subscribe(s => { if (s === 'SUBSCRIBED') ch.track({ uid: me, name: state.profile?.name || '', entry: editing }) })
    presence.push(ch)
  }
}
/** Tell teammates which entry this device has open (null when none). */
export function setEditing(entryId: string | null) {
  editing = entryId
  for (const c of presence) c.track({ uid: state.user?.id, name: state.profile?.name || '', entry: entryId }).catch(() => {})
}
