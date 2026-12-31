import { useState } from 'react'
import type { Editor } from '@tiptap/react'
import { BLOCKS } from '../blocks/registry'
import { Sheet } from '../components/ui'
import { bus } from '../lib/bus'

const TEXT_COLORS = ['#24262b', '#b5334f', '#c86a12', '#1d7a62', '#2d5ea8', '#5543b8', '#7a7468']
const HL_COLORS = ['#ffe7a3', '#ffd2dc', '#cdeee2', '#d6e4fb', '#e3dcff']

function B({ on, title, onClick, children, label, testid }: { on?: boolean; title: string; onClick: () => void; children: any; label?: string; testid?: string }) {
  return <button className={`tb ${on ? 'on' : ''}`} title={title} aria-label={title} data-testid={testid} onMouseDown={e => e.preventDefault()} onClick={onClick}>{children}{label && <span className="tbl">{label}</span>}</button>
}
const Sep = () => <span className="tsep" />

export function Toolbar({ editor, onFind, onComment, phone }: { editor: Editor; onFind: () => void; onComment: () => void; phone?: boolean }) {
  if (phone) return <PhoneToolbar editor={editor} onFind={onFind} onComment={onComment} />
  return <DesktopToolbar editor={editor} onFind={onFind} onComment={onComment} />
}

function DesktopToolbar({ editor, onFind, onComment }: { editor: Editor; onFind: () => void; onComment: () => void }) {
  const [pop, setPop] = useState('')
  const c = () => editor.chain().focus()
  const style = editor.isActive('heading', { level: 1 }) ? 'h1' : editor.isActive('heading', { level: 2 }) ? 'h2' : editor.isActive('heading', { level: 3 }) ? 'h3' : 'p'
  const align = (['center', 'right', 'justify'].find(a => editor.isActive({ textAlign: a })) || 'left')
  const run = (id: string) => BLOCKS.find(b => b.id === id)!.run(editor)
  const toggle = (p: string) => setPop(x => (x === p ? '' : p))
  return (
    <div className="toolbar" onMouseLeave={() => setPop('')}>
      <B title="Undo (Ctrl+Z)" onClick={() => c().undo().run()}>↶</B>
      <B title="Redo (Ctrl+Shift+Z)" onClick={() => c().redo().run()}>↷</B>
      <Sep />
      <select className="tsel" value={style} title="Text style" onChange={e => {
        const v = e.target.value
        if (v === 'p') c().setParagraph().run(); else c().setHeading({ level: Number(v[1]) as 1 | 2 | 3 }).run()
      }}>
        <option value="p">Body</option><option value="h1">Heading 1</option><option value="h2">Heading 2</option><option value="h3">Heading 3</option>
      </select>
      <B title="Bold (Ctrl+B)" on={editor.isActive('bold')} onClick={() => c().toggleBold().run()}><b>B</b></B>
      <B title="Italic (Ctrl+I)" on={editor.isActive('italic')} onClick={() => c().toggleItalic().run()}><i style={{ fontFamily: 'Georgia,serif' }}>I</i></B>
      <B title="Underline (Ctrl+U)" on={editor.isActive('underline')} onClick={() => c().toggleUnderline().run()}><u>U</u></B>
      <B title="Strikethrough" on={editor.isActive('strike')} onClick={() => c().toggleStrike().run()}><s>S</s></B>
      <span className="tpop">
        <B title="Text color" onClick={() => toggle('color')}><span style={{ textDecoration: 'underline', textDecorationColor: editor.getAttributes('textStyle').color || '#F2A65A', textDecorationThickness: 2 }}>A</span></B>
        {pop === 'color' && <div className="popm">{TEXT_COLORS.map(col => <button key={col} className="swatch" style={{ background: col }} onMouseDown={e => e.preventDefault()} onClick={() => { c().setColor(col).run(); setPop('') }} />)}<button className="popx" onClick={() => { c().unsetColor().run(); setPop('') }}>Clear</button></div>}
      </span>
      <span className="tpop">
        <B title="Highlight" on={editor.isActive('highlight')} onClick={() => toggle('hl')}><span className="hlA">H</span></B>
        {pop === 'hl' && <div className="popm">{HL_COLORS.map(col => <button key={col} className="swatch" style={{ background: col }} onMouseDown={e => e.preventDefault()} onClick={() => { c().setHighlight({ color: col }).run(); setPop('') }} />)}<button className="popx" onClick={() => { c().unsetHighlight().run(); setPop('') }}>Clear</button></div>}
      </span>
      <span className="tpop">
        <B title={`Align (${align})`} onClick={() => toggle('align')}>{align === 'center' ? '≡' : align === 'right' ? '⫶' : align === 'justify' ? '☰' : '≣'}</B>
        {pop === 'align' && <div className="popm col">{['left', 'center', 'right', 'justify'].map(a => <button key={a} className={`popi ${align === a ? 'on' : ''}`} onMouseDown={e => e.preventDefault()} onClick={() => { c().setTextAlign(a).run(); setPop('') }}>{a[0].toUpperCase() + a.slice(1)}</button>)}</div>}
      </span>
      <Sep />
      <B title="Bulleted list" on={editor.isActive('bulletList')} onClick={() => c().toggleBulletList().run()}>•≡</B>
      <B title="Numbered list" on={editor.isActive('orderedList')} onClick={() => c().toggleOrderedList().run()}>1.</B>
      <B title="Checklist" on={editor.isActive('taskList')} onClick={() => c().toggleTaskList().run()}>☑</B>
      <Sep />
      <B title="Division: label a part of the page (Code, Drive…)" label="Division" testid="tb-division" onClick={() => run('division')}>§</B>
      <B title="Insert table" label="Table" on={editor.isActive('table')} onClick={() => run('table')}>⊞</B>
      <B title="Decision matrix" label="Matrix" testid="tb-matrix" onClick={() => run('matrix')}>▦</B>
      <B title="Test log (trials + chart)" testid="tb-testlog" onClick={() => run('testlog')}>⌁</B>
      <B title="Image with annotations" label="Image" onClick={() => run('image')}>🖼</B>
      <B title="Design: vector drawing with editable points" label="Design" testid="tb-design" onClick={() => run('design')}>✦</B>
      <B title="Code block" label="Code" on={editor.isActive('codeBlock')} onClick={() => run('code')}>{'{ }'}</B>
      <B title="Math (KaTeX)" onClick={() => run('math')}>∑</B>
      <B title="Callout" on={editor.isActive('callout')} onClick={() => run('callout')}>⚑</B>
      <B title="Signature lines" onClick={() => run('signature')}>✍</B>
      <Sep />
      <B title="Find & replace (Ctrl+F)" onClick={onFind}>⌕</B>
      <B title="Comment on selection" onClick={onComment}>💬</B>
      <span className="tpop">
        <B title="More blocks" testid="tb-more" onClick={() => toggle('more')}>＋</B>
        {pop === 'more' && (
          <div className="popm col right" style={{ width: 230 }}>
            {BLOCKS.map(b => <button key={b.id} className="popi" onMouseDown={e => e.preventDefault()} onClick={() => { b.run(editor); setPop('') }}><span className="slash-i sm">{b.icon}</span>{b.label}</button>)}
          </div>
        )}
      </span>
    </div>
  )
}

/* ---------------- phones: one compact row + sheets ---------------- */
const nofocus = (e: { preventDefault: () => void }) => e.preventDefault()

/** The "+" insert sheet (also opened by the slash menu's "More…" on phones). */
export function InsertSheet({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  return (
    <Sheet title="Insert a block" onClose={onClose} testid="insert-sheet">
      <div className="ins-grid">
        {BLOCKS.map(b => (
          <button key={b.id} className="ins-b" onMouseDown={nofocus} onClick={() => { onClose(); b.run(editor) }} data-testid={'ins-' + b.id}>
            <span className="slash-i">{b.icon}</span><span className="ins-t"><b>{b.label}</b><span className="slash-s">{b.hint}</span></span>
          </button>
        ))}
      </div>
    </Sheet>
  )
}

function PhoneToolbar({ editor, onFind, onComment }: { editor: Editor; onFind: () => void; onComment: () => void }) {
  const [sheet, setSheet] = useState<'' | 'insert' | 'format'>('')
  const c = () => editor.chain().focus()
  const style = editor.isActive('heading', { level: 1 }) ? 'h1' : editor.isActive('heading', { level: 2 }) ? 'h2' : editor.isActive('heading', { level: 3 }) ? 'h3' : 'p'
  const align = (['center', 'right', 'justify'].find(a => editor.isActive({ textAlign: a })) || 'left')
  const setStyle = (v: string) => { if (v === 'p') c().setParagraph().run(); else c().setHeading({ level: Number(v[1]) as 1 | 2 | 3 }).run() }
  const close = () => setSheet('')
  return (
    <>
      <div className="toolbar phone" data-testid="phone-toolbar">
        <B title="Undo" onClick={() => c().undo().run()}>↶</B>
        <B title="Redo" onClick={() => c().redo().run()}>↷</B>
        <span className="tsep" />
        <select className="tsel" value={style} title="Text style" onChange={e => setStyle(e.target.value)}>
          <option value="p">Body</option><option value="h1">H1</option><option value="h2">H2</option><option value="h3">H3</option>
        </select>
        <B title="Bold" on={editor.isActive('bold')} onClick={() => c().toggleBold().run()}><b>B</b></B>
        <B title="Italic" on={editor.isActive('italic')} onClick={() => c().toggleItalic().run()}><i style={{ fontFamily: 'Georgia,serif' }}>I</i></B>
        <B title="Checklist" on={editor.isActive('taskList')} onClick={() => c().toggleTaskList().run()}>☑</B>
        <B title="Image (camera or gallery)" testid="tb-image" onClick={() => bus.emit('insert-image')}>▣</B>
        <span className="sp" />
        <button className="tb tb-ins" title="Insert a block" aria-label="Insert a block" data-testid="tb-insert" onMouseDown={nofocus} onClick={() => setSheet('insert')}>+</button>
        <button className="tb" title="More formatting" aria-label="More formatting" data-testid="tb-format" onMouseDown={nofocus} onClick={() => setSheet('format')}>Aa</button>
      </div>
      {sheet === 'insert' && <InsertSheet editor={editor} onClose={close} />}
      {sheet === 'format' && (
        <Sheet title="Format" onClose={close} testid="format-sheet">
          <div className="fmt">
            <div className="seg">{[['p', 'Body'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3']].map(([v, l]) => <button key={v} className={style === v ? 'on' : ''} onMouseDown={nofocus} onClick={() => setStyle(v)}>{l}</button>)}</div>
            <div className="fmt-row">
              <B title="Bold" on={editor.isActive('bold')} onClick={() => c().toggleBold().run()}><b>B</b></B>
              <B title="Italic" on={editor.isActive('italic')} onClick={() => c().toggleItalic().run()}><i style={{ fontFamily: 'Georgia,serif' }}>I</i></B>
              <B title="Underline" on={editor.isActive('underline')} onClick={() => c().toggleUnderline().run()}><u>U</u></B>
              <B title="Strikethrough" on={editor.isActive('strike')} onClick={() => c().toggleStrike().run()}><s>S</s></B>
              <B title="Bulleted list" on={editor.isActive('bulletList')} onClick={() => c().toggleBulletList().run()}>•≡</B>
              <B title="Numbered list" on={editor.isActive('orderedList')} onClick={() => c().toggleOrderedList().run()}>1.</B>
              <B title="Quote" on={editor.isActive('blockquote')} onClick={() => c().toggleBlockquote().run()}>❝</B>
            </div>
            <div className="ilab">Text color</div>
            <div className="fmt-row">{TEXT_COLORS.map(col => <button key={col} className="swatch lg" style={{ background: col }} onMouseDown={nofocus} onClick={() => c().setColor(col).run()} />)}<button className="popx" onMouseDown={nofocus} onClick={() => c().unsetColor().run()}>Clear</button></div>
            <div className="ilab">Highlight</div>
            <div className="fmt-row">{HL_COLORS.map(col => <button key={col} className="swatch lg" style={{ background: col }} onMouseDown={nofocus} onClick={() => c().setHighlight({ color: col }).run()} />)}<button className="popx" onMouseDown={nofocus} onClick={() => c().unsetHighlight().run()}>Clear</button></div>
            <div className="ilab">Align</div>
            <div className="seg">{['left', 'center', 'right', 'justify'].map(a => <button key={a} className={align === a ? 'on' : ''} onMouseDown={nofocus} onClick={() => c().setTextAlign(a).run()}>{a[0].toUpperCase() + a.slice(1)}</button>)}</div>
            <div className="fmt-acts">
              <button className="btn" onMouseDown={nofocus} onClick={() => { close(); onFind() }}>⌕ Find &amp; replace</button>
              <button className="btn" onMouseDown={nofocus} onClick={() => { close(); onComment() }}>💬 Comment on selection</button>
            </div>
          </div>
        </Sheet>
      )}
    </>
  )
}
