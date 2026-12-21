import { nativeComponent } from 'nsh'

export const MiniApp = nativeComponent<{ config: string }, { result: unknown }>('plugins.miniapp', {
  props: ['config'],
  events: ['result'],
})
