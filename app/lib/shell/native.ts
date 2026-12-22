import { nativeComponent } from 'nsh'

export const MiniApp = nativeComponent<{ config: string }, { result: unknown; log: unknown; rpc: unknown }>('plugins.miniapp', {
  props: ['config'],
  events: ['result', 'log', 'rpc'],
})
