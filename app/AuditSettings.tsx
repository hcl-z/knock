import { mount } from 'nsh'
import { Window } from 'nsh/desktop'
import { SettingsWindowContent } from './lib/settings-window'
import { appSettingsModel } from './lib/shell/settings'

mount(() => (
  <Window id="settings" kind="normal" title="设置" defaultSize={{ width: 880, height: 620 }}>
    <SettingsWindowContent model={appSettingsModel()} />
  </Window>
))
