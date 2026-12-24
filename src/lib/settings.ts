import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
export interface AppSettings { name: string; team: string; onboarded: boolean; lastEntryId: string; lastPreset: string; hiddenHeroes: string[]; localMode: boolean }
const DEF: AppSettings = { name: 'Daniel', team: '56721K', onboarded: false, lastEntryId: '', lastPreset: 'Judging copy', hiddenHeroes: [], localMode: false }
export function useSettings(): AppSettings | undefined {
  return useLiveQuery(async () => {
    const rows = await db.kv.toArray()
    const o: any = { ...DEF }
    for (const r of rows) if (r.key in DEF) o[r.key] = r.value
    return o as AppSettings
  }, [])
}
export const saveSetting = (k: keyof AppSettings, v: any) => db.kv.put({ key: k, value: v })
