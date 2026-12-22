import { host } from 'nsh'

export type HostEventName = 'enter' | 'ready' | 'show' | 'hide' | 'background' | 'menu' | 'schedule'

export type HostEventPayloads = {
  enter: null
  ready: null
  show: null
  hide: null
  background: { schedule?: string }
  menu: { id: string }
  schedule: { id: string }
}

const readyListeners = new Set<() => void>()
let readyFired = false

export function fireReady() {
  if (readyFired) return
  readyFired = true
  for (const listener of [...readyListeners]) {
    try {
      listener()
    } catch {}
  }
}

export function onEvent<K extends HostEventName>(
  name: K,
  handler: (payload: HostEventPayloads[K]) => void,
): () => void
export function onEvent<T = unknown>(name: string, handler: (payload: T) => void): () => void
export function onEvent(name: string, handler: (payload: unknown) => void): () => void {
  if (name === 'ready') {
    const listener = () => handler(null)
    readyListeners.add(listener)
    if (readyFired) setTimeout(listener, 0)
    return () => {
      readyListeners.delete(listener)
    }
  }
  return host.on(name, (data) => {
    handler((data ?? null) as never)
  })
}
