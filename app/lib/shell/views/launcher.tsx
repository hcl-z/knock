import { Text, View } from 'nsh'
import type { PasteEvent } from 'nsh'
import { Input } from 'nsh/base'
import { imageTriggerInput, matchFileTriggers, matchImageTriggers } from '../../plugins/triggers'
import { renderIcon } from '../../icons'
import {
  actionsOpen,
  clipboardFiles,
  droppedFiles,
  filesFromUris,
  pastedImage,
  query,
  refs,
  running,
  selected,
  showToast,
} from '../state'
import { C } from '../theme'
import { closeRunning, currentRow, onMiniResult, runRow } from '../commands'
import { commandRecords } from '../data'
import { syncFileHits } from '../files'
import { openActions, commandPanelSections } from '../actions'
import { DevLabel, Footer, MenuButton, ActionsPanel, Toast } from '../components'
import { Results } from '../results'
import { MiniApp } from '../native'
import { forwardPluginLog } from '../logs'
import { handleMiniRpc } from '../host-bridge'
import type { DropEvent } from '../types'

export async function handleLauncherDrop(event: DropEvent) {
  const files = await filesFromUris(event.uris ?? [], event.mimeTypes)
  if (files.length === 0) return
  droppedFiles.set(files)
  query.set('')
  selected.set(0)
  syncFileHits('')
  const records = commandRecords().map((item) => item.record)
  const imageFile = files.find((file) => !file.isDirectory && (file.type ?? '').startsWith('image/'))
  const matched = matchFileTriggers(records, files).length + (imageFile ? matchImageTriggers(records).length : 0)
  if (matched === 0) showToast('没有匹配的触发命令', 'err')
}

async function adoptClipboardFiles(uris: string[]) {
  const files = await filesFromUris(uris)
  if (files.length === 0) return
  clipboardFiles.set(files)
  pastedImage.set(null)
  query.set('')
  selected.set(0)
  syncFileHits('')
}

async function adoptPastedImage(files: File[]) {
  const file = files.find((item) => item.type.startsWith('image/')) ?? files[0]
  if (!file) return
  try {
    const bytes = Buffer.from(new Uint8Array(await file.arrayBuffer()))
    const type = file.type || 'image/png'
    const url = `data:${type};base64,${bytes.toString('base64')}`
    pastedImage.set(imageTriggerInput({ url, type }))
    clipboardFiles.set([])
    query.set('')
    selected.set(0)
    syncFileHits('')
  } catch (error) {
    showToast(`读取粘贴图片失败：${String(error)}`, 'err')
  }
}

export function handleLauncherPaste(event: PasteEvent) {
  if (event.uris.length > 0) {
    void adoptClipboardFiles(event.uris)
    return
  }
  if (event.files.length > 0) {
    void adoptPastedImage(event.files)
    return
  }
  if (event.text) {
    if (refs.searchInput) refs.searchInput.insertText(event.text)
    else query.set(query() + event.text)
  }
}

export function Launcher() {
  return (
    <View style={{ flex: 1 }} onFileDrop={(event: DropEvent) => void handleLauncherDrop(event)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 12 }}>
        {renderIcon('search', 19, C.faint)}
        <Input
          autoFocus
          ref={(node) => {
            refs.searchInput = node
          }}
          value={query()}
          pasteBehavior="report"
          onPaste={handleLauncherPaste}
          onChange={({ value }) => {
            query.set(value)
            selected.set(0)
            syncFileHits(value)
          }}
          onSubmit={() => runRow(currentRow())}
          placeholder="搜索 App 和命令..."
          testID="search-input"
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
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 16,
          paddingVertical: 10,
          borderBottomWidth: 1,
          borderBottomColor: C.hairline,
        }}
      >
        <View
          onPress={closeRunning}
          hoverStyle={{ opacity: 0.6 }}
          accessibilityLabel="返回"
          role="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
        >
          {renderIcon('arrow-left', 12, C.dim)}
          <Text style={{ color: C.dim, fontSize: 12 }}>返回 Esc</Text>
        </View>
        <Text style={{ color: C.text, fontSize: 13, fontWeight: 600 }}>{current.record.title}</Text>
        <If when={current.plugin.dev !== undefined}>
          <DevLabel />
        </If>
        <View style={{ flex: 1 }} />
        <Text
          onPress={() => {
            if (actionsOpen()) actionsOpen.set(false)
            else openActions(commandPanelSections(current))
          }}
          hoverStyle={{ opacity: 0.6 }}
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
          onLog={(data) => forwardPluginLog(current.plugin, current.record.command.name, data)}
          onRpc={(data) =>
            handleMiniRpc(current.plugin, current.record.command.name, data, (reply) =>
              refs.miniRef?.command('rpc-reply', reply),
            )
          }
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
