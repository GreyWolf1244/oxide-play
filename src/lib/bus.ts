type Fn = (...a: any[]) => void
const subs = new Map<string, Set<Fn>>()
export const bus = {
  on(ev: string, fn: Fn) { if (!subs.has(ev)) subs.set(ev, new Set()); subs.get(ev)!.add(fn); return () => { subs.get(ev)!.delete(fn) } },
  emit(ev: string, ...a: any[]) { subs.get(ev)?.forEach(f => f(...a)) },
}
