import { useEffect, useState } from 'react'
import { db, uid, type Asset } from '../db'
import { bus } from './bus'

/** Set by the cloud module: downloads a synced image this device doesn't have yet. */
let remoteFetch: ((id: string) => Promise<boolean>) | null = null
export const setRemoteFetch = (f: typeof remoteFetch) => { remoteFetch = f }

const cache = new Map<string, Promise<string>>()

async function downscale(blob: Blob, max: number): Promise<Blob> {
  const bmp = await createImageBitmap(blob)
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height))
  if (s >= 1) return blob
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return await new Promise<Blob>(r => c.toBlob(b => r(b || blob), 'image/jpeg', 0.8))
}

/** Object URL for an asset, optionally downscaled (print image quality). */
export function assetUrl(id: string, max = 0): Promise<string> {
  const key = id + '@' + max
  let p = cache.get(key)
  if (!p) {
    p = (async () => {
      let a = await db.assets.get(id)
      if (!a && remoteFetch && (await remoteFetch(id).catch(() => false))) a = await db.assets.get(id)
      if (!a) { cache.delete(key); return '' }
      const blob = max ? await downscale(a.blob, max) : a.blob
      return URL.createObjectURL(blob)
    })()
    cache.set(key, p)
  }
  return p
}

export function useAssetUrl(id: string | undefined | null, max = 0) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let live = true
    if (!id) { setUrl(''); return }
    assetUrl(id, max).then(u => live && setUrl(u))
    const off = bus.on('asset-ready', (a: string) => { if (a === id) assetUrl(id, max).then(u => live && setUrl(u)) })
    return () => { live = false; off() }
  }, [id, max])
  return url
}

export async function imageSize(blob: Blob) {
  const bmp = await createImageBitmap(blob)
  return { w: bmp.width, h: bmp.height }
}

/** Store an uploaded image (downscaled to ≤2400px) and return the asset. */
export async function saveImage(file: Blob, name = 'image'): Promise<Asset> {
  let blob = file
  const s = await imageSize(file)
  if (Math.max(s.w, s.h) > 2400) blob = await downscale(file, 2400)
  const size = await imageSize(blob)
  const a: Asset = { id: uid(), blob, type: blob.type, name, w: size.w, h: size.h }
  await db.assets.put(a)
  return a
}

export async function resizeToWebp(file: Blob, max = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return await new Promise<Blob>(r => c.toBlob(b => r(b || file), 'image/webp', 0.82))
}

export const blobToDataURL = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(b) })
export const dataURLToBlob = async (d: string) => (await fetch(d)).blob()
