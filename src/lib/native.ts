/* Android app (Capacitor) glue. On the web every function falls back to the browser way; the Capacitor plugins
   are only loaded inside the app (dynamic imports, so the web bundle stays lean). */
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { useEffect, useState } from 'react'
import { handleBack } from './back'
import { go } from './router'

export const isNative = Capacitor.isNativePlatform()

/* ---------------- files: pick images ---------------- */
function pickWithInput(accept: string, multiple = false): Promise<File[]> {
  return new Promise(resolve => {
    const inp = document.createElement('input'); inp.type = 'file'; if (accept) inp.accept = accept; inp.multiple = multiple
    inp.onchange = () => resolve(Array.from(inp.files || []))
    inp.click()
  })
}

/** One image: in the app, Android asks "Take photo" or "From gallery"; on the web, the file picker. */
export async function pickImage(): Promise<File | null> {
  if (!isNative) return (await pickWithInput('image/*'))[0] || null
  const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera')
  try {
    const p = await Camera.getPhoto({
      source: CameraSource.Prompt, resultType: CameraResultType.Uri, quality: 88, width: 2400, correctOrientation: true, saveToGallery: false,
      promptLabelHeader: 'Add an image', promptLabelPhoto: 'From gallery', promptLabelPicture: 'Take photo', promptLabelCancel: 'Cancel',
    })
    return await uriToFile(p.webPath!, 'photo.' + (p.format || 'jpeg'))
  } catch { return null } // cancelled
}

/** Several images (home screen photos). */
export async function pickImages(): Promise<File[]> {
  if (!isNative) return pickWithInput('image/*', true)
  const { Camera } = await import('@capacitor/camera')
  try {
    const r = await Camera.pickImages({ quality: 90, width: 2400 })
    return Promise.all(r.photos.map((p, i) => uriToFile(p.webPath, `image-${i}.${p.format || 'jpeg'}`)))
  } catch { return [] }
}

async function uriToFile(webPath: string, name: string) {
  const b = await (await fetch(webPath)).blob()
  return new File([b], name, { type: b.type || 'image/jpeg' })
}

/** A backup file to import. Android's picker can't filter by ".graphite", so the app shows every file. */
export async function pickBackupFile(): Promise<File | null> {
  return (await pickWithInput(isNative ? '' : '.graphite,application/json'))[0] || null
}

/* ---------------- files: save / share ---------------- */
/** Saves a text file the user keeps (backup). Web: a download. App: Download/Graphite/<name> (else the share sheet). */
export async function saveTextFile(name: string, text: string, mime = 'application/json'): Promise<{ where: string; share?: () => void }> {
  if (!isNative) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    return { where: 'Downloads' }
  }
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
  const share = async (uri: string) => { const { Share } = await import('@capacitor/share'); await Share.share({ title: name, files: [uri], dialogTitle: 'Save or send the backup' }).catch(() => {}) }
  for (const [dir, path, label] of [[Directory.ExternalStorage, 'Download/Graphite/' + name, 'Download/Graphite'], [Directory.Documents, 'Graphite/' + name, 'Documents/Graphite']] as const) {
    try {
      const r = await Filesystem.writeFile({ path, data: text, directory: dir, encoding: Encoding.UTF8, recursive: true })
      return { where: label, share: () => share(r.uri) }
    } catch { /* try the next place */ }
  }
  // no shared folder allowed: write to the app cache and open the share sheet (Drive, Files, email…)
  const r = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 })
  await share(r.uri)
  return { where: 'the share sheet' }
}

/* ---------------- print ---------------- */
interface PrintPlugin { print(o: { name: string; paper: string; landscape: boolean }): Promise<void> }
const GraphitePrint = registerPlugin<PrintPlugin>('GraphitePrint')
/** Opens the print dialog for what's in #print-root. App: Android's print dialog (with Save as PDF). Resolves when done. */
export async function printDocument(name: string, paper: string, landscape: boolean) {
  if (!isNative) { window.print(); return }
  await GraphitePrint.print({ name, paper, landscape })
}

/* ---------------- Uplink (in-app updates) ---------------- */
export interface UplinkState {
  kind: string; hasUpdate: boolean; busy: boolean; action: 'CHECK' | 'DOWNLOAD' | 'CANCEL' | 'INSTALL' | 'ALLOW' | 'NONE'; label: string; status: string
  installedVersion: string; installedVersionCode: number; lastCheckedAt: number; autoCheck: boolean; name: string
  fraction?: number; versionName?: string; versionCode?: number; apkSize?: number; notes?: string[]
}
interface UplinkPlugin {
  getState(): Promise<UplinkState>; check(): Promise<UplinkState>; primary(): Promise<UplinkState>; cancel(): Promise<UplinkState>
  setAutoCheck(o: { on: boolean }): Promise<UplinkState>; open(): Promise<void>
  addListener(ev: 'state', fn: (s: UplinkState) => void): Promise<PluginListenerHandle>
}
export const Uplink = registerPlugin<UplinkPlugin>('Uplink')

/** Uplink's state, live (null on the web). */
export function useUplink(): UplinkState | null {
  const [s, setS] = useState<UplinkState | null>(null)
  useEffect(() => {
    if (!isNative) return
    let h: PluginListenerHandle | undefined, live = true
    Uplink.getState().then(x => live && setS(x)).catch(() => {})
    Uplink.addListener('state', x => setS(x)).then(x => { if (live) h = x; else x.remove() })
    return () => { live = false; h?.remove() }
  }, [])
  return s
}

/* ---------------- app shell: back button, status bar ---------------- */
let started = false
export async function initNative() {
  if (!isNative || started) return
  started = true
  document.documentElement.classList.add('native')
  const { App } = await import('@capacitor/app')
  App.addListener('backButton', ({ canGoBack }) => {
    if (handleBack()) return                       // an open sheet / dialog / menu closes first
    const home = !location.hash || location.hash === '#/' || location.hash === '#'
    if (home) { App.minimizeApp(); return }
    if (canGoBack) history.back(); else go('')
  })
  import('@capacitor/status-bar').then(({ StatusBar, Style }) => { StatusBar.setStyle({ style: Style.Dark }).catch(() => {}); StatusBar.setBackgroundColor({ color: '#141619' }).catch(() => {}) })
}
