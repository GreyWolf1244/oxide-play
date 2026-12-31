/* Design export: a standalone SVG file (images embedded) and a PNG rendered from it. */
import { renderToStaticMarkup } from 'react-dom/server'
import { db } from '../db'
import { blobToDataURL } from '../lib/assets'
import { DesignSVG, ImgOverride } from './render'
import type { Item, Scene } from './model'

function assetIds(items: Item[], out = new Set<string>()) {
  for (const it of items) { if (it.t === 'image' && it.assetId) out.add(it.assetId); if (it.items) assetIds(it.items, out) }
  return out
}

export async function sceneToSVG(scene: Scene): Promise<string> {
  const urls: Record<string, string> = {}
  for (const id of assetIds(scene.items)) { const a = await db.assets.get(id); if (a) urls[id] = await blobToDataURL(a.blob) }
  const body = renderToStaticMarkup(<ImgOverride.Provider value={urls}><DesignSVG scene={scene} pre="x" className="" xmlns /></ImgOverride.Provider>)
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + body.replace('<svg ', '<svg xmlns:xlink="http://www.w3.org/1999/xlink" ')
}

export async function sceneToPNG(scene: Scene, scale = 2): Promise<Blob> {
  const svg = await sceneToSVG(scene)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('Could not render the drawing')); img.src = url })
    const c = document.createElement('canvas')
    c.width = Math.round(scene.w * scale); c.height = Math.round(scene.h * scale)
    const g = c.getContext('2d')!
    g.drawImage(img, 0, 0, c.width, c.height)
    return await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('PNG failed'))), 'image/png'))
  } finally { URL.revokeObjectURL(url) }
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}
export const fileName = (s: string) => (s.trim() || 'design').replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-').slice(0, 60) || 'design'
