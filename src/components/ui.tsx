import { useEffect, useRef, useState, type ReactNode } from 'react'
import { bus } from '../lib/bus'
import { useBack } from '../lib/back'

/** True on phone-width screens (the layout switches at 760px). */
export function useIsPhone() {
  const q = '(max-width: 760px)'
  const [m, setM] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches)
  useEffect(() => { const mq = matchMedia(q); const f = () => setM(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f) }, [])
  return m
}

/** Bottom sheet (phones) for menus, inspectors and settings. side='left' makes it a drawer. Back button / Escape / backdrop close it. */
export function Sheet({ title, onClose, children, side = 'bottom', className = '', testid, actions }: { title?: ReactNode; onClose: () => void; children: ReactNode; side?: 'bottom' | 'left'; className?: string; testid?: string; actions?: ReactNode }) {
  useBack(true, onClose)
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [onClose])
  return (
    <div className={`gx-sheet-bg ${side}`} onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={`gx-sheet ${side} ${className}`} role="dialog" data-testid={testid}>
        {side === 'bottom' && <div className="gx-grab" onClick={onClose} />}
        {title && <div className="gx-sheet-h"><h3>{title}</h3>{actions}<button className="ib" onClick={onClose} aria-label="Close">✕</button></div>}
        <div className="gx-sheet-b">{children}</div>
      </div>
    </div>
  )
}

export function Modal({ title, onClose, children, width = 520, footer }: { title?: ReactNode; onClose: () => void; children: ReactNode; width?: number; footer?: ReactNode }) {
  useBack(true, onClose)
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [onClose])
  return (
    <div className="gx-overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="gx-modal" style={{ width }} role="dialog">
        {title && <div className="gx-modal-h"><h3>{title}</h3><button className="ib" onClick={onClose} aria-label="Close">✕</button></div>}
        <div className="gx-modal-b">{children}</div>
        {footer && <div className="gx-modal-f">{footer}</div>}
      </div>
    </div>
  )
}

/* Promise-based prompt / confirm, rendered by <DialogHost/> */
type Req = { kind: 'ask' | 'confirm'; title: string; label?: string; value?: string; ok?: string; danger?: boolean; resolve: (v: any) => void }
export const ask = (title: string, value = '', label = '', ok = 'Save') => new Promise<string | null>(resolve => bus.emit('dialog', { kind: 'ask', title, value, label, ok, resolve }))
export const confirmBox = (title: string, label = '', ok = 'Delete', danger = true) => new Promise<boolean>(resolve => bus.emit('dialog', { kind: 'confirm', title, label, ok, danger, resolve }))
type TAct = { label: string; run: () => void }
export const toast = (text: string, action?: TAct | TAct[]) => bus.emit('toast', { text, actions: action ? (Array.isArray(action) ? action : [action]) : [] })

export function DialogHost() {
  const [req, setReq] = useState<Req | null>(null)
  const [val, setVal] = useState('')
  const [toasts, setToasts] = useState<{ id: number; text: string; actions: TAct[] }[]>([])
  const inp = useRef<HTMLInputElement>(null)
  useEffect(() => bus.on('dialog', (r: Req) => { setReq(r); setVal(r.value || '') }), [])
  useEffect(() => bus.on('toast', (t: any) => {
    const id = Date.now() + Math.random()
    setToasts(x => [...x, { id, ...t }])
    setTimeout(() => setToasts(x => x.filter(y => y.id !== id)), t.actions?.length ? 7000 : 3200)
  }), [])
  useEffect(() => { if (req?.kind === 'ask') setTimeout(() => inp.current?.select(), 30) }, [req])
  const done = (v: any) => { req?.resolve(v); setReq(null) }
  return (
    <>
      {req && (
        <Modal title={req.title} onClose={() => done(req.kind === 'ask' ? null : false)} width={420}
          footer={<><button className="btn" onClick={() => done(req.kind === 'ask' ? null : false)}>Cancel</button><button className={`btn ${req.danger ? 'danger' : 'p'}`} onClick={() => done(req.kind === 'ask' ? val : true)}>{req.ok}</button></>}>
          {req.label && <p className="muted" style={{ marginBottom: 10 }}>{req.label}</p>}
          {req.kind === 'ask' && <input ref={inp} className="field" value={val} onChange={e => setVal(e.target.value)} onKeyDown={e => e.key === 'Enter' && done(val)} />}
        </Modal>
      )}
      <div className="gx-toasts">
        {toasts.map(t => (
          <div key={t.id} className="gx-toast" data-testid="toast"><span className="gx-toast-t">{t.text}</span>{t.actions.map(a => <button key={a.label} onClick={() => { a.run(); setToasts(x => x.filter(y => y.id !== t.id)) }}>{a.label}</button>)}</div>
        ))}
      </div>
    </>
  )
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button className={`tog ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}><i /></button>
}

export function Select<T extends string | number>({ value, onChange, options, style }: { value: T; onChange: (v: T) => void; options: { v: T; l: string }[]; style?: any }) {
  return (
    <select className="sel" style={style} value={String(value)} onChange={e => { const o = options.find(o => String(o.v) === e.target.value); if (o) onChange(o.v) }}>
      {options.map(o => <option key={String(o.v)} value={String(o.v)}>{o.l}</option>)}
    </select>
  )
}

export function StageTag({ stage, paper }: { stage: { short: string; color: string; bg: string; paperBg: string; paperFg: string; label: string }; paper?: boolean }) {
  return <span className="tag" style={paper ? { background: stage.paperBg, color: stage.paperFg } : { background: stage.bg, color: stage.color }}>{paper ? stage.label : stage.short}</span>
}
