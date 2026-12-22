import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node as PMNode } from '@tiptap/pm/model'

export const searchKey = new PluginKey('gx-search')

export function findMatches(doc: PMNode, term: string, caseSensitive = false) {
  const out: { from: number; to: number }[] = []
  if (!term) return out
  const t = caseSensitive ? term : term.toLowerCase()
  doc.descendants((node, pos) => {
    if (!node.isText) return
    const s = caseSensitive ? node.text! : node.text!.toLowerCase()
    let i = s.indexOf(t)
    while (i >= 0) { out.push({ from: pos + i, to: pos + i + t.length }); i = s.indexOf(t, i + t.length) }
  })
  return out
}

export const SearchHighlight = Extension.create({
  name: 'gxSearch',
  addProseMirrorPlugins() {
    return [new Plugin({
      key: searchKey,
      state: {
        init: () => ({ term: '', current: -1 }),
        apply(tr, v) { const m = tr.getMeta(searchKey); return m ? { ...v, ...m } : v },
      },
      props: {
        decorations(state) {
          const { term, current } = searchKey.getState(state)
          if (!term) return DecorationSet.empty
          const ms = findMatches(state.doc, term)
          return DecorationSet.create(state.doc, ms.map((m, i) => Decoration.inline(m.from, m.to, { class: i === current ? 'gx-find cur' : 'gx-find' })))
        },
      },
    })]
  },
})
