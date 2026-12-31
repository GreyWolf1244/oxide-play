/* Read-only renderer for entry documents (TipTap JSON → React).
   Used by Print Studio pages and Home thumbnails. Keeps the same CSS classes as
   the editor so pagination measures the same. */
import React, { type ReactNode } from 'react'
import type { JSONContent } from '@tiptap/core'
import { lowlight } from '../lib/highlight'
import { MatrixView, TestLogView, FigureImage, MathRender, SignatureView, DivisionView } from '../blocks/views'
import { DesignSVG } from '../design/render'
import { normScene, sceneText } from '../design/model'

export interface RenderCtx {
  imgMax?: number
  showComments?: boolean
  entryNo?: number
  figNos?: WeakMap<object, number>
}

export function figureNumbers(doc: JSONContent) {
  const m = new WeakMap<object, number>()
  let n = 0
  const walk = (x: JSONContent) => { if (x.type === 'figure' || x.type === 'design') m.set(x, ++n); x.content?.forEach(walk) }
  walk(doc)
  return m
}

function hast(nodes: any[], k = 'h'): ReactNode[] {
  return nodes.map((n, i) => {
    if (n.type === 'text') return n.value
    if (n.type === 'element') return React.createElement(n.tagName, { key: k + i, className: (n.properties?.className || []).join(' ') }, hast(n.children || [], k + i + '-'))
    return null
  })
}
function Code({ node }: { node: JSONContent }) {
  const code = (node.content || []).map(t => t.text || '').join('')
  const lang = node.attrs?.language || 'python'
  let kids: ReactNode[] = [code]
  try { if (lowlight.registered(lang)) kids = hast(lowlight.highlight(lang, code).children as any[]) } catch { /* plain */ }
  return <pre data-lang={lang}><code className={`hljs language-${lang}`}>{kids}</code></pre>
}

function marks(text: ReactNode, ms: JSONContent['marks'], ctx: RenderCtx, key: string): ReactNode {
  let out = text
  for (const m of ms || []) {
    const a = m.attrs || {}
    switch (m.type) {
      case 'bold': out = <strong key={key + 'b'}>{out}</strong>; break
      case 'italic': out = <em key={key + 'i'}>{out}</em>; break
      case 'underline': out = <u key={key + 'u'}>{out}</u>; break
      case 'strike': out = <s key={key + 's'}>{out}</s>; break
      case 'code': out = <code key={key + 'c'}>{out}</code>; break
      case 'textStyle': out = <span key={key + 't'} style={{ color: a.color || undefined }}>{out}</span>; break
      case 'highlight': out = <mark key={key + 'h'} style={{ backgroundColor: a.color || undefined }}>{out}</mark>; break
      case 'link': out = <a key={key + 'l'} href={a.href}>{out}</a>; break
      case 'qtime': out = <span key={key + 'q'} className="gx-qtime">{out}</span>; break
      case 'comment': out = ctx.showComments ? <span key={key + 'k'} className="gx-cmt">{out}</span> : out; break
    }
  }
  return out
}

function kids(node: JSONContent, ctx: RenderCtx, key: string) {
  return (node.content || []).map((c, i) => <StaticNode key={key + i} node={c} ctx={ctx} k={key + i + '.'} />)
}
const align = (n: JSONContent) => (n.attrs?.textAlign && n.attrs.textAlign !== 'left' ? { textAlign: n.attrs.textAlign } : undefined)

export function StaticNode({ node, ctx, k = 'n' }: { node: JSONContent; ctx: RenderCtx; k?: string }): any {
  const a = node.attrs || {}
  switch (node.type) {
    case 'text': return marks(node.text, node.marks, ctx, k)
    case 'hardBreak': return <br />
    case 'paragraph': return <p style={align(node)}>{node.content?.length ? kids(node, ctx, k) : <br />}</p>
    case 'heading': return React.createElement('h' + (a.level || 1), { style: align(node) }, kids(node, ctx, k))
    case 'bulletList': return <ul>{kids(node, ctx, k)}</ul>
    case 'orderedList': return <ol start={a.start || 1}>{kids(node, ctx, k)}</ol>
    case 'listItem': return <li>{kids(node, ctx, k)}</li>
    case 'taskList': return <ul data-type="taskList">{kids(node, ctx, k)}</ul>
    case 'taskItem': return <li data-checked={a.checked ? 'true' : 'false'}><label><input type="checkbox" checked={!!a.checked} readOnly /></label><div>{kids(node, ctx, k)}</div></li>
    case 'blockquote': return <blockquote>{kids(node, ctx, k)}</blockquote>
    case 'horizontalRule': return <hr />
    case 'codeBlock': return <Code node={node} />
    case 'table': return <div className="tableWrapper"><table><tbody>{kids(node, ctx, k)}</tbody></table></div>
    case 'tableRow': return <tr>{kids(node, ctx, k)}</tr>
    case 'tableHeader': return <th colSpan={a.colspan || 1} rowSpan={a.rowspan || 1}>{kids(node, ctx, k)}</th>
    case 'tableCell': return <td colSpan={a.colspan || 1} rowSpan={a.rowspan || 1}>{kids(node, ctx, k)}</td>
    case 'callout': return <div className={`gx-callout k-${a.kind || 'result'}`}>{kids(node, ctx, k)}</div>
    case 'columns': return <div className="gx-columns">{kids(node, ctx, k)}</div>
    case 'column': return <div className="gx-col">{kids(node, ctx, k)}</div>
    case 'pageBreak': return null
    case 'decisionMatrix': return <div className="gx-node"><MatrixView attrs={a as any} /></div>
    case 'testLog': return <div className="gx-node"><TestLogView attrs={a as any} /></div>
    case 'mathBlock': return <div className="gx-node"><MathRender latex={a.latex} /></div>
    case 'signature': return <div className="gx-node"><SignatureView attrs={a as any} /></div>
    case 'division': return <div className="gx-node gx-divnode"><DivisionView attrs={a as any} /></div>
    case 'design': {
      const n = ctx.figNos?.get(node) || 0
      return (
        <div className="gx-node gx-figure gx-design">
          <div className="gx-figbox" style={{ width: `${a.width || 100}%` }}>
            <DesignSVG scene={normScene(a.scene)} pre="p" />
            <div className="gx-caption"><span className="gx-fignum-s">Fig {ctx.entryNo ?? ''}.{n}</span>{a.caption ? <span> · {a.caption}</span> : null}</div>
          </div>
        </div>
      )
    }
    case 'figure': {
      const n = ctx.figNos?.get(node) || 0
      return (
        <div className="gx-node gx-figure">
          <div className="gx-figbox" style={{ width: `${a.width}%` }}>
            <FigureImage attrs={a as any} maxPx={ctx.imgMax || 0} />
            <div className="gx-caption"><span className="gx-fignum-s">Fig {ctx.entryNo ?? ''}.{n}</span>{a.caption ? <span> · {a.caption}</span> : null}</div>
          </div>
        </div>
      )
    }
    default: return node.content ? <div>{kids(node, ctx, k)}</div> : null
  }
}

/** Plain text of a doc (search index, word count). */
export function docText(doc: JSONContent): string {
  const out: string[] = []
  const walk = (n: JSONContent) => {
    if (n.text) out.push(n.text)
    const a = n.attrs || {}
    if (n.type === 'decisionMatrix') out.push(a.title, ...(a.criteria || []).map((c: any) => c.name), ...(a.options || []).map((o: any) => o.name))
    if (n.type === 'testLog') out.push(a.title, a.metric, ...(a.series || []).map((s: any) => s.name))
    if (n.type === 'figure' && a.caption) out.push(a.caption)
    if (n.type === 'design') out.push(a.caption || '', ...sceneText(a.scene), '\n')
    if (n.type === 'mathBlock') out.push(a.latex)
    if (n.type === 'division' && a.name) out.push(a.name, '\n')
    n.content?.forEach(walk)
    if (['paragraph', 'heading', 'listItem', 'taskItem', 'codeBlock', 'tableCell', 'tableHeader'].includes(n.type || '')) out.push('\n')
  }
  walk(doc)
  return out.join(' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim()
}
export const wordCount = (t: string) => (t.match(/[A-Za-z0-9’']+/g) || []).length
