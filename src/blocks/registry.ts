/* Insertable block registry: drives the "/" slash menu and the "+ Block" menu.
   A future SVG vector-canvas block plugs in here (id 'canvas'), with its node in
   nodes.tsx and a view in views.tsx, and a case in render/StaticDoc.tsx. */
import type { Editor } from '@tiptap/core'
import { bus } from '../lib/bus'
import { markDivisionInsert } from './nodes'
import { designNode, emptyScene } from '../design/model'

export interface BlockDef { id: string; label: string; icon: string; hint: string; keywords: string; run: (e: Editor) => void }

// Atom blocks get a paragraph after them so the cursor lands below instead of selecting (and overwriting) the block.
const ins = (e: Editor, content: any) => e.chain().focus().insertContent(Array.isArray(content) ? content : [content, { type: 'paragraph' }]).run()

export const BLOCKS: BlockDef[] = [
  { id: 'h1', label: 'Heading 1', icon: 'H1', hint: 'Big section heading', keywords: 'title heading', run: e => e.chain().focus().setNode('heading', { level: 1 }).run() },
  { id: 'h2', label: 'Heading 2', icon: 'H2', hint: 'Medium heading', keywords: 'subtitle heading', run: e => e.chain().focus().setNode('heading', { level: 2 }).run() },
  { id: 'h3', label: 'Heading 3', icon: 'H3', hint: 'Small heading', keywords: 'heading', run: e => e.chain().focus().setNode('heading', { level: 3 }).run() },
  { id: 'division', label: 'Division', icon: '§', hint: 'Label a part of the page: Code, Drive…', keywords: 'division section part header label code program drive intake', run: e => { markDivisionInsert(); ins(e, { type: 'division', attrs: { name: '', color: '' } }) } },
  { id: 'bullet', label: 'Bulleted list', icon: '•', hint: 'Simple list', keywords: 'ul list bullet', run: e => e.chain().focus().toggleBulletList().run() },
  { id: 'number', label: 'Numbered list', icon: '1.', hint: 'Steps in order', keywords: 'ol ordered list number', run: e => e.chain().focus().toggleOrderedList().run() },
  { id: 'check', label: 'Checklist', icon: '☑', hint: 'To-dos with checkboxes', keywords: 'todo task check', run: e => e.chain().focus().toggleTaskList().run() },
  { id: 'table', label: 'Table', icon: '⊞', hint: '3 × 3 table with header', keywords: 'grid table', run: e => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { id: 'matrix', label: 'Decision matrix', icon: '▦', hint: 'Weighted criteria, auto winner', keywords: 'decision matrix score weight select', run: e => ins(e, { type: 'decisionMatrix' }) },
  { id: 'testlog', label: 'Test log', icon: '⌁', hint: 'Trials table + auto chart', keywords: 'test trials chart data log', run: e => ins(e, { type: 'testLog' }) },
  { id: 'image', label: 'Image', icon: '🖼', hint: 'Photo with annotations & caption', keywords: 'image photo picture figure', run: () => bus.emit('insert-image') },
  { id: 'design', label: 'Design', icon: '✦', hint: 'Vector drawing: shapes, pen, dimensions', keywords: 'design draw drawing vector shape sketch diagram cad dimension svg pen bezier', run: e => { const n = designNode(emptyScene()); ins(e, n); setTimeout(() => bus.emit('design-edit', n.attrs.did), 60) } },
  { id: 'code', label: 'Code', icon: '{ }', hint: 'Python / C++ with highlighting', keywords: 'code python cpp program', run: e => e.chain().focus().setCodeBlock({ language: 'python' }).run() },
  { id: 'math', label: 'Math', icon: '∑', hint: 'KaTeX equation', keywords: 'math equation latex formula', run: e => ins(e, { type: 'mathBlock', attrs: { latex: '' } }) },
  { id: 'callout', label: 'Callout', icon: '⚑', hint: 'Highlighted note or result', keywords: 'callout note result warning box', run: e => e.chain().focus().insertContent({ type: 'callout', attrs: { kind: 'result' }, content: [{ type: 'paragraph' }] }).run() },
  { id: 'quote', label: 'Quote', icon: '❝', hint: 'Block quote', keywords: 'quote', run: e => e.chain().focus().toggleBlockquote().run() },
  { id: 'columns', label: 'Two columns', icon: '◫', hint: 'Side-by-side layout', keywords: 'columns two layout side', run: e => e.chain().focus().insertContent({ type: 'columns', content: [{ type: 'column', content: [{ type: 'paragraph' }] }, { type: 'column', content: [{ type: 'paragraph' }] }] }).run() },
  { id: 'divider', label: 'Divider', icon: '—', hint: 'Horizontal line', keywords: 'hr rule divider line', run: e => e.chain().focus().setHorizontalRule().run() },
  { id: 'pagebreak', label: 'Page break', icon: '⤓', hint: 'Start a new page', keywords: 'page break new page', run: e => ins(e, [{ type: 'pageBreak' }, { type: 'paragraph' }]) },
  { id: 'signature', label: 'Signature lines', icon: '✍', hint: 'Written by / witnessed by', keywords: 'signature witness sign', run: e => ins(e, { type: 'signature' }) },
]
