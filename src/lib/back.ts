/* Back-button stack: open sheets, dialogs and menus register a closer; Android's back button (and Escape in
   sheets) closes the top one before navigating back. */
import { useEffect, useRef } from 'react'

const stack: { id: number; fn: () => void }[] = []
let n = 0

export function handleBack(): boolean {
  const top = stack[stack.length - 1]
  if (!top) return false
  top.fn()
  return true
}

/** While `active`, the back button calls `fn` (usually: close me). */
export function useBack(active: boolean, fn: () => void) {
  const ref = useRef(fn); ref.current = fn
  useEffect(() => {
    if (!active) return
    const id = ++n
    stack.push({ id, fn: () => ref.current() })
    return () => { const i = stack.findIndex(x => x.id === id); if (i >= 0) stack.splice(i, 1) }
  }, [active])
}
