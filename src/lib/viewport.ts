import { useEffect, useState } from 'react'
/** Pixels the on-screen keyboard covers at the bottom of the layout viewport (0 when closed or not measurable). */
export function useKeyboardInset() {
  const [k, setK] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport; if (!vv) return
    const f = () => setK(Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop))))
    f(); vv.addEventListener('resize', f); vv.addEventListener('scroll', f)
    return () => { vv.removeEventListener('resize', f); vv.removeEventListener('scroll', f) }
  }, [])
  return k
}
