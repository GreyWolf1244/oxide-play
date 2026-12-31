/* Old address (greywolf1244.github.io/oxide-play/graphite/): a dismissible "Graphite moved" banner.
   No automatic redirect: IndexedDB is per-origin, so device-only notebooks stay here until exported. */
import { useEffect, useRef, useState } from 'react'

export const NEW_HOME = 'https://ctrlaltdelete1244.github.io/graphite/'
const KEY = 'gx-moved-dismissed'
const isOld = () => typeof location !== 'undefined' && location.hostname === 'greywolf1244.github.io'

export function MovedBanner() {
  const [show, setShow] = useState(() => isOld() && !localStorage.getItem(KEY))
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = document.documentElement
    if (!show || !ref.current) { root.style.removeProperty('--moved-h'); return }
    const el = ref.current
    const ro = new ResizeObserver(() => root.style.setProperty('--moved-h', el.offsetHeight + 'px'))
    ro.observe(el)
    return () => { ro.disconnect(); root.style.removeProperty('--moved-h') }
  }, [show])
  if (!show) return null
  return (
    <div className="moved" ref={ref} role="status" data-testid="moved-banner">
      <span className="moved-t">
        <b>Graphite moved to <a href={NEW_HOME}>ctrlaltdelete1244.github.io/graphite</a></b>
        <span> — signed-in notebooks sync automatically; for device-only notebooks, export a backup in <a href="#/settings">Settings</a> and import it there.</span>
      </span>
      <a className="btn p sm" href={NEW_HOME}>Open the new address</a>
      <button className="ib" aria-label="Dismiss" title="Dismiss" onClick={() => { localStorage.setItem(KEY, '1'); setShow(false) }}>✕</button>
    </div>
  )
}
