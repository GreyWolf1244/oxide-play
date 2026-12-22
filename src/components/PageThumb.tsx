import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Entry } from '../db'
import { StaticNode, figureNumbers } from '../render/StaticDoc'

/** Miniature of an entry's first page. */
export function PageThumb({ entry, height = 118 }: { entry: Entry; height?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.2)
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return
    const ro = new ResizeObserver(() => setScale(el.clientWidth / 560))
    ro.observe(el); return () => ro.disconnect()
  }, [])
  const blocks = (entry.doc.content || []).slice(0, 8)
  const ctx = useMemo(() => ({ figNos: figureNumbers(entry.doc), imgMax: 400 }), [entry.doc])
  return (
    <div className="thumb" ref={ref} style={{ height }}>
      <div className="thumb-in paper-content" style={{ transform: `scale(${scale})` }}>
        <div className="thumb-title">{entry.title}</div>
        {blocks.map((b, i) => <StaticNode key={i} node={b} ctx={ctx} k={'t' + i} />)}
      </div>
    </div>
  )
}
