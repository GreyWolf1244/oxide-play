import { db } from '../db'
import { blobToDataURL, dataURLToBlob } from './assets'
import { saveTextFile } from './native'
import { confirmBox } from '../components/ui'

/** One-file backup: every table, images embedded as data URLs. */
export async function exportBackup() {
  const [notebooks, sections, entries, snapshots, templates, presets, kv, assets, heroes] = await Promise.all([
    db.notebooks.toArray(), db.sections.toArray(), db.entries.toArray(), db.snapshots.toArray(), db.templates.toArray(), db.presets.toArray(), db.kv.toArray(), db.assets.toArray(), db.heroes.toArray(),
  ])
  const data = {
    format: 'graphite-backup', version: 1, exportedAt: new Date().toISOString(),
    notebooks, sections, entries: entries.filter(e => !e.deleted), snapshots, templates, presets, kv,
    assets: await Promise.all(assets.map(async a => ({ ...a, blob: await blobToDataURL(a.blob) }))),
    heroes: await Promise.all(heroes.map(async h => ({ ...h, blob: await blobToDataURL(h.blob) }))),
  }
  const d = new Date()
  const name = `graphite-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.graphite`
  // web: a download; Android app: Download/Graphite/ (or the share sheet)
  return { name, ...(await saveTextFile(name, JSON.stringify(data))) }
}

/** Returns false when the user said no. */
export async function importBackup(file: File) {
  let data: any
  try { data = JSON.parse(await file.text()) } catch { throw new Error('Not a Graphite backup file') }
  if (data?.format !== 'graphite-backup') throw new Error('Not a Graphite backup file')
  if (!(await confirmBox('Import this backup?', 'Importing replaces everything currently saved in Graphite on this device.', 'Import and replace'))) return false
  const assets = await Promise.all((data.assets || []).map(async (a: any) => ({ ...a, blob: await dataURLToBlob(a.blob) })))
  const heroes = await Promise.all((data.heroes || []).map(async (h: any) => ({ ...h, blob: await dataURLToBlob(h.blob) })))
  await db.transaction('rw', [db.notebooks, db.sections, db.entries, db.snapshots, db.templates, db.presets, db.kv, db.assets, db.heroes], async () => {
    for (const t of [db.notebooks, db.sections, db.entries, db.snapshots, db.templates, db.presets, db.kv, db.assets, db.heroes]) await t.clear()
    await db.notebooks.bulkPut(data.notebooks || []); await db.sections.bulkPut(data.sections || []); await db.entries.bulkPut(data.entries || [])
    await db.snapshots.bulkPut(data.snapshots || []); await db.templates.bulkPut(data.templates || []); await db.presets.bulkPut(data.presets || [])
    await db.kv.bulkPut(data.kv || []); await db.assets.bulkPut(assets); await db.heroes.bulkPut(heroes)
  })
  if (!(await db.kv.get('onboarded'))) await db.kv.put({ key: 'onboarded', value: true })
  return true
}
