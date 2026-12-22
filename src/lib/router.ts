import { useEffect, useState } from 'react'
export function parseHash() {
  const h = location.hash.replace(/^#\/?/, '')
  const [path, q = ''] = h.split('?')
  return { parts: path.split('/').filter(Boolean), query: new URLSearchParams(q) }
}
export function useRoute() {
  const [r, setR] = useState(parseHash)
  useEffect(() => { const f = () => setR(parseHash()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [])
  return r
}
export const go = (path: string) => { location.hash = '#/' + path.replace(/^\//, '') }
