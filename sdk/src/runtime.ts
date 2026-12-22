import { mount as nshMount, type Component } from 'nsh'
import { fireReady } from './events'

export { computed, effect, keymap, resource, signal } from 'nsh'
export type { Accessor, Keymap, ListRef, Resource, Signal } from 'nsh'

export function mount<P extends object>(app: Component<P>, props?: P): () => void {
  const dispose = nshMount(app, props)
  setTimeout(() => fireReady(), 0)
  return dispose
}
