import { Node, Mark, Extension, mergeAttributes } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextStyle from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import Highlight from '@tiptap/extension-highlight'
import TextAlign from '@tiptap/extension-text-align'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import Table from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import Placeholder from '@tiptap/extension-placeholder'
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight'
import { useEffect, useRef, useState } from 'react'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { lowlight } from '../lib/highlight'
import { bus } from '../lib/bus'
import { MatrixView, TestLogView, FigureImage, MathRender, SignatureView, DivisionView } from './views'
import { DesignSVG } from '../design/render'
import { emptyScene, normScene } from '../design/model'
import { uid } from '../db'

const json = (def: any) => ({
  default: def,
  parseHTML: (el: HTMLElement) => { try { return JSON.parse(el.getAttribute('data-json') || '') } catch { return def } },
  renderHTML: () => ({}),
})

/* Print behaviour attributes on every top-level block. */
export const PRINTABLE = ['paragraph', 'heading', 'bulletList', 'orderedList', 'taskList', 'table', 'codeBlock', 'blockquote', 'horizontalRule', 'decisionMatrix', 'testLog', 'figure', 'mathBlock', 'callout', 'columns', 'signature', 'division', 'design']
export const PrintAttrs = Extension.create({
  name: 'printAttrs',
  addGlobalAttributes() {
    return [{
      types: PRINTABLE,
      attributes: {
        keepWithNext: { default: false, renderHTML: a => (a.keepWithNext ? { 'data-keep': '1' } : {}), parseHTML: el => el.getAttribute('data-keep') === '1' },
        hideInPrint: { default: false, renderHTML: a => (a.hideInPrint ? { 'data-noprint': '1' } : {}), parseHTML: el => el.getAttribute('data-noprint') === '1' },
        breakBefore: { default: false, renderHTML: a => (a.breakBefore ? { 'data-break': '1' } : {}), parseHTML: el => el.getAttribute('data-break') === '1' },
      },
    }]
  },
})

function Shell({ selected, children, className = '', node }: { selected: boolean; children: any; className?: string; node: any }) {
  return (
    <NodeViewWrapper className={`gx-node ${className} ${selected ? 'is-sel' : ''} ${node.attrs.hideInPrint ? 'noprint-flag' : ''}`} contentEditable={false} data-drag-handle="">
      {children}
    </NodeViewWrapper>
  )
}

/* ---- Decision matrix ---- */
export const DecisionMatrix = Node.create({
  name: 'decisionMatrix', group: 'block', atom: true, draggable: true, selectable: true,
  addAttributes() {
    return {
      title: { default: 'Decision matrix' },
      criteria: json([{ name: 'Speed', weight: 3 }, { name: 'Reliability', weight: 3 }, { name: 'Cost', weight: 1 }]),
      options: json([{ name: 'Option A', scores: [5, 5, 5] }, { name: 'Option B', scores: [5, 5, 5] }]),
    }
  },
  parseHTML: () => [{ tag: 'div[data-type="decision-matrix"]' }],
  renderHTML: ({ HTMLAttributes, node }) => ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'decision-matrix', 'data-json': JSON.stringify(node.attrs) })],
  addNodeView() {
    return ReactNodeViewRenderer((p: NodeViewProps) => (
      <Shell selected={p.selected} node={p.node}><MatrixView attrs={p.node.attrs as any} editable={p.editor.isEditable} onChange={a => p.updateAttributes(a)} /></Shell>
    ))
  },
})

/* ---- Test log ---- */
export const TestLog = Node.create({
  name: 'testLog', group: 'block', atom: true, draggable: true, selectable: true,
  addAttributes() {
    return {
      title: { default: 'Test log' }, metric: { default: 'Result' }, higherBetter: { default: true }, trials: { default: 5 },
      series: json([{ name: 'Setup A', values: [] }, { name: 'Setup B', values: [] }]),
    }
  },
  parseHTML: () => [{ tag: 'div[data-type="test-log"]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'test-log' })],
  addNodeView() {
    return ReactNodeViewRenderer((p: NodeViewProps) => (
      <Shell selected={p.selected} node={p.node}><TestLogView attrs={p.node.attrs as any} editable={p.editor.isEditable} onChange={a => p.updateAttributes(a)} /></Shell>
    ))
  },
})

/* ---- Figure (image + annotations + caption) ---- */
function FigureNV(p: NodeViewProps) {
  const a = p.node.attrs as any
  return (
    <NodeViewWrapper className={`gx-node gx-figure ${p.selected ? 'is-sel' : ''}`} contentEditable={false} data-drag-handle="">
      <div className="gx-figbox" style={{ width: `${a.width}%` }}>
        <FigureImage attrs={a} onDouble={() => bus.emit('annotate', p.getPos())} />
        <div className="gx-caption">
          <span className="gx-fignum" />
          <input className="gx-inl" placeholder="Add a caption" value={a.caption} onChange={e => p.updateAttributes({ caption: e.target.value })} />
        </div>
      </div>
    </NodeViewWrapper>
  )
}
export const Figure = Node.create({
  name: 'figure', group: 'block', atom: true, draggable: true, selectable: true,
  addAttributes() {
    return { assetId: { default: '' }, w: { default: 800 }, h: { default: 600 }, crop: json(null), shapes: json([]), width: { default: 70 }, caption: { default: '' } }
  },
  parseHTML: () => [{ tag: 'figure[data-type="figure"]' }],
  renderHTML: ({ HTMLAttributes }) => ['figure', mergeAttributes(HTMLAttributes, { 'data-type': 'figure' })],
  addNodeView() { return ReactNodeViewRenderer(FigureNV) },
})

/* ---- Design (vector drawing; scene JSON in attrs, edited full-screen) ---- */
function DesignNV(p: NodeViewProps) {
  const a = p.node.attrs as any
  const scene = normScene(a.scene)
  const editable = p.editor.isEditable
  const open = () => bus.emit('design-edit', a.did)
  return (
    <NodeViewWrapper className={`gx-node gx-figure gx-design ${p.selected ? 'is-sel' : ''} ${a.hideInPrint ? 'noprint-flag' : ''}`} contentEditable={false} data-drag-handle="" data-did={a.did}>
      <div className="gx-figbox" style={{ width: `${a.width}%` }}>
        <div className={`gx-design-box ${scene.items.length ? '' : 'empty'}`} onDoubleClick={open}>
          <DesignSVG scene={scene} pre="n" />
          {!scene.items.length && <div className="gx-design-empty">Empty drawing · {editable ? 'tap Edit to draw' : 'nothing drawn yet'}</div>}
          <button className="gx-design-edit" onMouseDown={e => e.preventDefault()} onClick={open} data-testid="design-edit">{editable ? '✎ Edit drawing' : 'View drawing'}</button>
        </div>
        <div className="gx-caption">
          <span className="gx-fignum" />
          <input className="gx-inl" placeholder={editable ? 'Add a caption' : ''} readOnly={!editable} value={a.caption} onChange={e => p.updateAttributes({ caption: e.target.value })} />
        </div>
      </div>
    </NodeViewWrapper>
  )
}
export const DesignBlock = Node.create({
  name: 'design', group: 'block', atom: true, draggable: true, selectable: true,
  addAttributes() {
    return { did: { default: '' }, scene: json(emptyScene()), width: { default: 100 }, caption: { default: '' } }
  },
  parseHTML: () => [{ tag: 'figure[data-type="design"]' }],
  renderHTML: ({ HTMLAttributes, node }) => ['figure', mergeAttributes(HTMLAttributes, { 'data-type': 'design', 'data-json': JSON.stringify(node.attrs.scene) })],
  addNodeView() { return ReactNodeViewRenderer(DesignNV) },
  // every design keeps a unique id (copy / paste on the page duplicates attrs)
  addProseMirrorPlugins() {
    return [new Plugin({
      key: new PluginKey('gx-design-ids'),
      appendTransaction: (trs, _old, state) => {
        if (!trs.some(t => t.docChanged)) return null
        const seen = new Set<string>()
        let tr: any = null
        state.doc.descendants((n, pos) => {
          if (n.type.name !== 'design') return
          const did = n.attrs.did
          if (!did || seen.has(did)) { tr = tr || state.tr; tr.setNodeMarkup(pos, undefined, { ...n.attrs, did: uid() }).setMeta('addToHistory', false) }
          else seen.add(did)
        })
        return tr
      },
    })]
  },
})

/* ---- Math (KaTeX) ---- */
function MathNV(p: NodeViewProps) {
  const [edit, setEdit] = useState(!p.node.attrs.latex)
  const ta = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (edit) { const t = setTimeout(() => ta.current?.focus(), 60); return () => clearTimeout(t) } }, [edit])
  return (
    <Shell selected={p.selected} node={p.node} className="gx-mathnode">
      <div onClick={() => setEdit(true)} title="Click to edit LaTeX"><MathRender latex={p.node.attrs.latex} /></div>
      {edit && p.editor.isEditable && (
        <div className="gx-mathedit">
          <textarea ref={ta} value={p.node.attrs.latex} placeholder="e.g. \tau = F \cdot r" onChange={e => p.updateAttributes({ latex: e.target.value })} onKeyDown={e => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) setEdit(false) }} />
          <button onClick={() => setEdit(false)}>Done</button>
        </div>
      )}
    </Shell>
  )
}
export const MathBlock = Node.create({
  name: 'mathBlock', group: 'block', atom: true, draggable: true, selectable: true,
  addAttributes() { return { latex: { default: '' } } },
  parseHTML: () => [{ tag: 'div[data-type="math"]', getAttrs: el => ({ latex: (el as HTMLElement).getAttribute('data-latex') || '' }) }],
  renderHTML: ({ HTMLAttributes, node }) => ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'math', 'data-latex': node.attrs.latex })],
  addNodeView() { return ReactNodeViewRenderer(MathNV) },
})

/* ---- Signature ---- */
export const Signature = Node.create({
  name: 'signature', group: 'block', atom: true, draggable: true, selectable: true,
  addAttributes() { return { left: { default: 'Written by' }, leftName: { default: '' }, right: { default: 'Witnessed by' }, rightName: { default: '' }, showDate: { default: true } } },
  parseHTML: () => [{ tag: 'div[data-type="signature"]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'signature' })],
  addNodeView() {
    return ReactNodeViewRenderer((p: NodeViewProps) => (
      <Shell selected={p.selected} node={p.node}><SignatureView attrs={p.node.attrs as any} editable={p.editor.isEditable} onChange={a => p.updateAttributes(a)} /></Shell>
    ))
  },
})

/* ---- Callout ---- */
export const Callout = Node.create({
  name: 'callout', group: 'block', content: 'block+', defining: true,
  addAttributes() { return { kind: { default: 'result', parseHTML: el => el.getAttribute('data-kind') || 'result' } } },
  parseHTML: () => [{ tag: 'div[data-type="callout"]' }],
  renderHTML: ({ HTMLAttributes, node }) => ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'callout', 'data-kind': node.attrs.kind, class: `gx-callout k-${node.attrs.kind}` }), 0],
})

/* ---- Page break ---- */
export const PageBreak = Node.create({
  name: 'pageBreak', group: 'block', atom: true, selectable: true,
  parseHTML: () => [{ tag: 'div[data-type="page-break"]' }],
  renderHTML: () => ['div', { 'data-type': 'page-break', class: 'gx-pagebreak' }, ['span', {}, 'Page break']],
})

/* ---- Two columns ---- */
export const Column = Node.create({
  name: 'column', content: 'block+', isolating: true,
  parseHTML: () => [{ tag: 'div[data-type="column"]' }],
  renderHTML: () => ['div', { 'data-type': 'column', class: 'gx-col' }, 0],
})
export const Columns = Node.create({
  name: 'columns', group: 'block', content: 'column column', isolating: true, defining: true,
  parseHTML: () => [{ tag: 'div[data-type="columns"]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'columns', class: 'gx-columns' }), 0],
})

/* ---- Division: a labeled section header inside a page. Everything after it, up to
   the next division, belongs to it (Home quick add targets these). ---- */
export let lastDivisionInsert = 0
export const markDivisionInsert = () => { lastDivisionInsert = Date.now() }
function DivisionNV(p: NodeViewProps) {
  const [fresh] = useState(() => !p.node.attrs.name && Date.now() - lastDivisionInsert < 1500)
  return (
    <Shell selected={p.selected} node={p.node} className="gx-divnode">
      <DivisionView attrs={p.node.attrs as any} editable={p.editor.isEditable} autoFocus={fresh} onChange={a => p.updateAttributes(a)} />
    </Shell>
  )
}
export const Division = Node.create({
  name: 'division', group: 'block', atom: true, draggable: true, selectable: true,
  addAttributes() { return { name: { default: '' }, color: { default: '' } } },
  parseHTML: () => [{ tag: 'div[data-type="division"]', getAttrs: el => ({ name: (el as HTMLElement).getAttribute('data-name') || '', color: (el as HTMLElement).getAttribute('data-color') || '' }) }],
  renderHTML: ({ HTMLAttributes, node }) => ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'division', 'data-name': node.attrs.name, 'data-color': node.attrs.color })],
  addNodeView() { return ReactNodeViewRenderer(DivisionNV) },
})

/* ---- Quick-note time label (small, subtle) ---- */
export const QTime = Mark.create({
  name: 'qtime', inclusive: false,
  parseHTML: () => [{ tag: 'span.gx-qtime' }],
  renderHTML: () => ['span', { class: 'gx-qtime' }, 0],
})

/* ---- Comment mark ---- */
export const CommentMark = Mark.create({
  name: 'comment', inclusive: false,
  addAttributes() { return { id: { default: '' } } },
  parseHTML: () => [{ tag: 'span[data-comment]', getAttrs: el => ({ id: (el as HTMLElement).getAttribute('data-comment') }) }],
  renderHTML: ({ HTMLAttributes }) => ['span', { 'data-comment': HTMLAttributes.id, class: 'gx-cmt' }, 0],
})

/* Keep an empty paragraph at the end of the doc so you can always type after a block. */
export const TrailingParagraph = Extension.create({
  name: 'gxTrailing',
  addProseMirrorPlugins() {
    return [new Plugin({
      key: new PluginKey('gx-trailing'),
      appendTransaction: (_trs, _old, state) => {
        const last = state.doc.lastChild
        if (last && last.type.name === 'paragraph') return null
        return state.tr.insert(state.doc.content.size, state.schema.nodes.paragraph.create()).setMeta('addToHistory', false)
      },
    })]
  },
})

export function editorExtensions(placeholder = "Type '/' for blocks, or just start writing…") {
  return [
    StarterKit.configure({ codeBlock: false, heading: { levels: [1, 2, 3] } }),
    Underline, TextStyle, Color, Highlight.configure({ multicolor: true }),
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    TaskList, TaskItem.configure({ nested: true }),
    Table.configure({ resizable: false }), TableRow, TableHeader, TableCell,
    CodeBlockLowlight.configure({ lowlight, defaultLanguage: 'python' }),
    Placeholder.configure({ placeholder, includeChildren: false }),
    DecisionMatrix, TestLog, Figure, DesignBlock, MathBlock, Signature, Callout, PageBreak, Column, Columns, Division, QTime, CommentMark, PrintAttrs, TrailingParagraph,
  ]
}
