import { Text, View } from 'nsh'
import { Input } from 'nsh/base'
import { stat as fsStat } from 'fs/promises'
import { matchFileTriggers, matchImageTriggers } from '../../plugins/triggers'
import type { TriggerFile } from '../../plugins/types'
import { renderIcon } from '../../icons'
import { C, actionsOpen, droppedFiles, query, refs, running, selected, showToast } from '../state'
import { closeRunning, currentRow, onMiniResult, runRow } from '../commands'
import { commandRecords } from '../data'
import { openActions, commandPanelSections } from '../actions'
import { Footer, MenuButton, ActionsPanel, Toast } from '../components'
import { Results } from '../results'
import { MiniApp } from '../native'
import type { DropEvent } from '../types'

export function pathFromFileUrl(uri: string): string {
  try {
    return decodeURIComponent(new URL(uri).pathname)
  } catch {
    return uri.startsWith('/') ? uri : ''
  }
}

export async function handleLauncherDrop(event: DropEvent) {
  const uris = event.uris ?? []
  const types = event.mimeTypes ?? []
  const files: TriggerFile[] = []
  for (let i = 0; i < uris.length; i++) {
    const path = pathFromFileUrl(uris[i])
    if (!path) continue
    const info = await fsStat(path).catch(() => null)
    const name = path.split('/').filter(Boolean).pop() ?? path
    files.push({ path, name, type: types[i] || undefined, isDirectory: info?.isDirectory() === true })
  }
  if (files.length === 0) return
  droppedFiles.set(files)
  query.set('')
  selected.set(0)
  const records = commandRecords().map((item) => item.record)
  const imageFile = files.find((file) => !file.isDirectory && (file.type ?? '').startsWith('image/'))
  const matched = matchFileTriggers(records, files).length + (imageFile ? matchImageTriggers(records).length : 0)
  if (matched === 0) showToast('没有匹配的触发命令', 'err')
}

export function Launcher() {
  return (
    <View style={{ flex: 1 }} onFileDrop={(event: DropEvent) => void handleLauncherDrop(event)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 12 }}>
        {renderIcon('search', 19, C.faint)}
        <Input
          autoFocus
          value={query()}
          onChange={({ value }) => {
            query.set(value)
            selected.set(0)
          }}
          onSubmit={() => runRow(currentRow())}
          placeholder="搜索 App 和命令..."
          style={{ flex: 1, color: C.text, fontSize: 20, backgroundColor: 'transparent', placeholderColor: C.faint, caretColor: C.text }}
        />
      </View>
      <View style={{ flex: 1 }}>{Results()}</View>
      <MenuButton />
      <Footer />
      {actionsOpen() ? <ActionsPanel /> : null}
      <Toast />
    </View>
  )
}

export function CommandView() {
  const current = running()
  if (!current) return null
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.hairline }}>
        <View onPress={closeRunning} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {renderIcon('arrow-left', 12, C.dim)}
          <Text style={{ color: C.dim, fontSize: 12 }}>返回 Esc</Text>
        </View>
        <Text style={{ color: C.text, fontSize: 13, fontWeight: 600 }}>{current.record.title}</Text>
        <View style={{ flex: 1 }} />
        <Text
          onPress={() => {
            if (actionsOpen()) actionsOpen.set(false)
            else openActions(commandPanelSections(current))
          }}
          style={{ color: C.dim, fontSize: 12 }}
        >
          操作 ⌘K
        </Text>
        <Text style={{ color: C.faint, fontSize: 11 }}>{current.record.pluginName}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <MiniApp
          config={current.config}
          onResult={onMiniResult}
          style={{ flex: 1 }}
          ref={(ref) => {
            refs.miniRef = ref ?? null
          }}
        />
      </View>
      {actionsOpen() ? <ActionsPanel /> : null}
      <Toast />
    </View>
  )
}
