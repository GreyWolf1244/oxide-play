/* Visual pagination for the editor: one ProseMirror document flows across fixed
   paper pages. After each layout change we measure top-level blocks (ignoring the
   spacers we inserted) and insert spacer widgets so that no block crosses a page
   boundary. Honors pageBreak nodes and per-block keepWithNext / breakBefore. */
import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'

export interface PageGeom { C: number; P: number; head: number }
export const pagKey = new PluginKey('gx-pagination')

type Brk = [number, number] // [doc pos, spacer height]

export function computeBreaks(view: EditorView, g: PageGeom): { breaks: Brk[]; pages: number } | null {
  const dom = view.dom as HTMLElement
  const doc = view.state.doc
  const els: HTMLElement[] = []
  let acc = 0
  const tops: number[] = [], bottoms: number[] = []
  for (const c of Array.from(dom.children) as HTMLElement[]) {
    if (c.classList.contains('pg-spacer')) { acc += c.offsetHeight; continue }
    if (c.classList.contains('ProseMirror-gapcursor') || c.classList.contains('ProseMirror-widget')) continue
    els.push(c)
    tops.push(c.offsetTop - acc)
    bottoms.push(c.offsetTop - acc + c.offsetHeight)
  }
  if (els.length !== doc.childCount) return null
  const out: Brk[] = []
  let shift = 0, pos = 0, forceNext = false, lastBottom = g.head
  for (let i = 0; i < doc.childCount; i++) {
    const node = doc.child(i)
    let top = g.head + tops[i] + shift
    const bottom = g.head + bottoms[i] + shift
    let checkBottom = bottom
    if (node.attrs.keepWithNext && i + 1 < doc.childCount) checkBottom = Math.max(bottom, g.head + bottoms[i + 1] + shift)
    const page = Math.floor(top / g.P)
    const pageStart = page * g.P, pageEnd = pageStart + g.C
    const notFirst = top > pageStart + 1
    let brk = false
    if ((forceNext || node.attrs.breakBefore) && notFirst) brk = true
    else if (top > pageEnd) brk = true
    else if (checkBottom > pageEnd + 0.5 && notFirst) brk = true
    if (brk) {
      const sp = Math.round((page + 1) * g.P - top)
      out.push([pos, sp]); shift += sp; top += sp
    }
    lastBottom = g.head + bottoms[i] + shift
    forceNext = node.type.name === 'pageBreak'
    pos += node.nodeSize
  }
  const pages = Math.max(1, Math.floor(Math.max(0, lastBottom - 1) / g.P) + 1)
  return { breaks: out, pages }
}

function decos(doc: any, breaks: Brk[]) {
  return DecorationSet.create(doc, breaks.map(([pos, h]) => Decoration.widget(pos, () => {
    const d = document.createElement('div'); d.className = 'pg-spacer'; d.style.height = h + 'px'; d.contentEditable = 'false'; return d
  }, { side: -1, key: `sp${pos}-${h}`, ignoreSelection: true })))
}

export const Pagination = Extension.create<{ geom: () => PageGeom; onPages: (n: number) => void }>({
  name: 'gxPagination',
  addOptions() { return { geom: () => ({ C: 900, P: 1080, head: 0 }), onPages: () => {} } },
  addProseMirrorPlugins() {
    const opts = this.options
    return [new Plugin({
      key: pagKey,
      state: {
        init: () => ({ breaks: [] as Brk[], set: DecorationSet.empty }),
        apply(tr, val) {
          const m = tr.getMeta(pagKey)
          if (m) return { breaks: m as Brk[], set: decos(tr.doc, m) }
          if (!tr.docChanged) return val
          return { breaks: val.breaks.map(([p, h]) => [tr.mapping.map(p, -1), h] as Brk), set: val.set.map(tr.mapping, tr.doc) }
        },
      },
      props: { decorations: state => (pagKey.getState(state) as any).set },
      view(view) {
        let raf = 0, lastPages = -1
        const run = () => {
          raf = 0
          if (!view.dom.isConnected) return
          const r = computeBreaks(view, opts.geom())
          if (!r) return
          const cur = (pagKey.getState(view.state) as any).breaks as Brk[]
          if (JSON.stringify(cur) !== JSON.stringify(r.breaks)) view.dispatch(view.state.tr.setMeta(pagKey, r.breaks).setMeta('addToHistory', false))
          if (r.pages !== lastPages) { lastPages = r.pages; opts.onPages(r.pages) }
        }
        const schedule = () => { if (!raf) raf = requestAnimationFrame(run) }
        const ro = new ResizeObserver(schedule)
        ro.observe(view.dom)
        const onImg = (e: Event) => { if ((e.target as HTMLElement).tagName === 'IMG' || (e.target as any).tagName === 'image') schedule() }
        view.dom.addEventListener('load', onImg, true)
        ;(view as any).__gxRepaginate = schedule
        schedule()
        return { update: schedule, destroy() { ro.disconnect(); cancelAnimationFrame(raf); view.dom.removeEventListener('load', onImg, true) } }
      },
    })]
  },
})
