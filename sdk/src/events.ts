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

export function onEvent<K extends HostEventName>(
  name: K,
  handler: (payload: HostEventPayloads[K]) => void,
): () => void
export function onEvent<T = unknown>(name: string, handler: (payload: T) => void): () => void
export function onEvent(name: string, handler: (payload: unknown) => void): () => void {
  return host.on(name, (data) => {
    handler((data ?? null) as never)
  })
}
