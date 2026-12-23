import { Extension } from '@tiptap/core'
import Suggestion from '@tiptap/suggestion'
import { PluginKey } from '@tiptap/pm/state'
import { useEffect, useState } from 'react'
import { BLOCKS, type BlockDef } from '../blocks/registry'
import { bus } from '../lib/bus'

type SlashState = { items: BlockDef[]; rect: DOMRect | null; command: (b: BlockDef) => void } | null
let keyHandler: ((e: KeyboardEvent) => boolean) | null = null

export const SlashCommand = Extension.create({
  name: 'gxSlash',
  addProseMirrorPlugins() {
    return [Suggestion({
      editor: this.editor,
      char: '/',
      pluginKey: new PluginKey('gx-slash'),
      allowSpaces: false,
      startOfLine: false,
      items: ({ query }) => {
        const q = query.toLowerCase()
        const rank = (b: typeof BLOCKS[number]) => (b.label.toLowerCase().startsWith(q) ? 0 : b.label.toLowerCase().includes(q) ? 1 : 2)
        return BLOCKS.filter(b => (b.label + ' ' + b.keywords).toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b)).slice(0, 12)
      },
      command: ({ editor, range, props }) => { editor.chain().focus().deleteRange(range).run(); (props as BlockDef).run(editor) },
      render: () => ({
        onStart: p => bus.emit('slash', { items: p.items, rect: p.clientRect?.() || null, command: p.command }),
        onUpdate: p => bus.emit('slash', { items: p.items, rect: p.clientRect?.() || null, command: p.command }),
        onKeyDown: p => (keyHandler ? keyHandler(p.event) : false),
        onExit: () => bus.emit('slash', null),
      }),
    })]
  },
})

export function SlashMenu() {
  const [st, setSt] = useState<SlashState>(null)
  const [idx, setIdx] = useState(0)
  useEffect(() => bus.on('slash', (s: SlashState) => { setSt(s); setIdx(0) }), [])
  useEffect(() => {
    keyHandler = (e: KeyboardEvent) => {
      if (!st || !st.items.length) return false
      if (e.key === 'ArrowDown') { setIdx(i => (i + 1) % st.items.length); return true }
      if (e.key === 'ArrowUp') { setIdx(i => (i - 1 + st.items.length) % st.items.length); return true }
      if (e.key === 'Enter') { st.command(st.items[idx]); return true }
      if (e.key === 'Escape') { setSt(null); return true }
      return false
    }
    return () => { keyHandler = null }
  }, [st, idx])
  if (!st || !st.rect || !st.items.length) return null
  const top = Math.min(st.rect.bottom + 6, window.innerHeight - 340)
  return (
    <div className="slash" style={{ left: st.rect.left, top }} data-testid="slash-menu">
      <div className="slash-h">Blocks</div>
      {st.items.map((b, i) => (
        <div key={b.id} className={`slash-row ${i === idx ? 'on' : ''}`} onMouseEnter={() => setIdx(i)} onMouseDown={e => { e.preventDefault(); st.command(b) }}>
          <span className="slash-i">{b.icon}</span><div><div>{b.label}</div><div className="slash-s">{b.hint}</div></div>
        </div>
      ))}
    </div>
  )
}
