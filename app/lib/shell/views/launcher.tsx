import { Image, Text, View } from 'nsh'
import type { JSX, PasteEvent } from 'nsh'
import { Input } from 'nsh/base'
import { imageTriggerInput, matchFileTriggers, matchImageTriggers } from '../../plugins/triggers'
import { renderIcon, type IconName } from '../../icons'
import type { TriggerFile } from '../../plugins/types'
import {
  actionsOpen,
  clipboardFiles,
  droppedFiles,
  filesFromUris,
  pastedImage,
  pastedText,
  query,
  refs,
  running,
  selected,
  showToast,
  viewActions,
  viewFilter,
  viewFilterOpen,
  viewSearchBar,
  viewSearchFocused,
  viewSearchText,
} from '../state'
import {
  viewActionTriggered,
  viewFilterLabel,
  viewPrimaryAction,
  viewSearchChanged,
} from '../view-bars'
import { C } from '../theme'
import { closeRunning, currentRow, onMiniResult, runRow } from '../commands'
import { commandRecords } from '../data'
import { syncFileHits } from '../files'
import { openActions, commandPanelSections } from '../actions'
import { DevLabel } from '../components'
import { Results } from '../results'
import { MiniApp } from '../native'
import { forwardPluginLog } from '../logs'
import { handleMiniRpc } from '../host-bridge'
import type { DropEvent } from '../types'

export async function handleLauncherDrop(event: DropEvent) {
  const files = await filesFromUris(event.uris ?? [], event.mimeTypes)
  if (files.length === 0) return
  droppedFiles.set(files)
  clipboardFiles.set([])
  pastedImage.set(null)
  pastedText.set(null)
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
  droppedFiles.set([])
  pastedImage.set(null)
  pastedText.set(null)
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
    droppedFiles.set([])
    clipboardFiles.set([])
    pastedText.set(null)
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
  if (event.text.trim()) {
    pastedText.set(event.text)
    droppedFiles.set([])
    clipboardFiles.set([])
    pastedImage.set(null)
    query.set('')
    selected.set(0)
    syncFileHits('')
  }
}

function clearPastedImage() {
  pastedImage.set(null)
  selected.set(0)
}

function clearFilesPreview() {
  if (droppedFiles().length > 0) droppedFiles.set([])
  else clipboardFiles.set([])
  selected.set(0)
}

function convertPastedText() {
  const text = pastedText()
  pastedText.set(null)
  const plain = oneLine(text)
  query.set(plain)
  selected.set(0)
  syncFileHits(plain)
}

function oneLine(value: string | null): string {
  return (value ?? '').replace(/\s+/g, ' ').trim()
}

function filesIcon(file: TriggerFile | undefined): IconName {
  if (!file) return 'file'
  if ((file.type ?? '').startsWith('image/')) return 'image'
  return file.isDirectory ? 'folder' : 'file'
}

function chipStyle() {
  return {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 7,
    height: 32,
    maxWidth: 360,
    paddingLeft: 5,
    paddingRight: 5,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: C.hairline,
    backgroundColor: C.card,
    boxShadow: `0 1px 2px ${C.shadow}`,
    flexShrink: 0,
  }
}

function chipBadge(content: JSX.Element) {
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: 6,
        backgroundColor: C.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {content}
    </View>
  )
}

function chipMeta(text: string) {
  return (
    <View
      style={{
        paddingHorizontal: 5,
        paddingVertical: 1,
        borderRadius: 5,
        backgroundColor: C.chip,
        flexShrink: 0,
      }}
    >
      <Text style={{ color: C.dim, fontSize: 11, fontWeight: 600 }}>{text}</Text>
    </View>
  )
}

function chipClose(label: string, onPress: () => void) {
  return (
    <View
      onPress={onPress}
      hoverStyle={{ backgroundColor: C.chip }}
      activeStyle={{ scale: 0.9 }}
      accessibilityLabel={label}
      role="button"
      style={{
        width: 22,
        height: 22,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {renderIcon('x', 12, C.dim)}
    </View>
  )
}

function FilesChip(props: { files: () => TriggerFile[]; onClear: () => void }) {
  return (
    <View style={chipStyle()}>
      {chipBadge(renderIcon(filesIcon(props.files()[0]), 13, C.accent))}
      <Text
        style={{ color: C.text, fontSize: 13, fontWeight: 600, flexShrink: 1, minWidth: 0, numberOfLines: 1, textOverflow: 'ellipsis' }}
      >
        {props.files()[0]?.name ?? ''}
      </Text>
      <If when={props.files().length > 1}>
        {chipMeta(`+${props.files().length - 1}`)}
      </If>
      {chipClose('移除文件', props.onClear)}
    </View>
  )
}

function TextChip(props: { text: () => string | null; onClear: () => void }) {
  return (
    <View style={chipStyle()}>
      {chipBadge(<Text style={{ color: C.accent, fontSize: 11, fontWeight: 700, fontFamily: 'Menlo' }}>T</Text>)}
      <Text
        style={{ color: C.text, fontSize: 13, fontWeight: 500, flexShrink: 1, minWidth: 0, numberOfLines: 1, textOverflow: 'ellipsis' }}
      >
        {oneLine(props.text())}
      </Text>
      {chipMeta(`${(props.text() ?? '').length} 字`)}
      {chipClose('转为文字', props.onClear)}
    </View>
  )
}

export function Launcher() {
  return (
    <View style={{ flex: 1 }} onFileDrop={(event: DropEvent) => void handleLauncherDrop(event)}>
      <View
        style={{
          height: 64,
          flexShrink: 0,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 22,
        }}
      >
        <If
          when={pastedImage() !== null}
          else={
            <If
              when={droppedFiles().length > 0 || clipboardFiles().length > 0}
              else={
                <If when={pastedText() !== null} else={renderIcon('search', 20, C.dim, 1.9)}>
                  <TextChip text={() => pastedText()} onClear={convertPastedText} />
                </If>
              }
            >
              <FilesChip
                files={() => (droppedFiles().length > 0 ? droppedFiles() : clipboardFiles())}
                onClear={clearFilesPreview}
              />
            </If>
          }
        >
            <View style={{ width: 34, height: 34, flexShrink: 0 }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  overflow: 'hidden',
                  borderWidth: 1,
                  borderColor: C.hairline,
                  backgroundColor: C.field,
                }}
              >
                <Image src={pastedImage()?.url ?? ''} style={{ width: 34, height: 34, objectFit: 'cover' }} />
              </View>
              <View
                onPress={clearPastedImage}
                hoverStyle={{ opacity: 0.75 }}
                activeStyle={{ scale: 0.9 }}
                accessibilityLabel="移除粘贴的图片"
                role="button"
                style={{
                  position: 'absolute',
                  top: -5,
                  right: -5,
                  width: 18,
                  height: 18,
                  borderRadius: 9,
                  borderWidth: 1,
                  borderColor: C.hairline,
                  backgroundColor: C.card,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {renderIcon('x', 10, C.dim)}
              </View>
            </View>
          </If>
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
            placeholder={pastedImage() !== null || clipboardFiles().length > 0 || droppedFiles().length > 0 || pastedText() !== null ? '筛选结果' : '搜索 App 和命令…'}
            testID="search-input"
            style={{
              flex: 1,
              minWidth: 0,
              color: C.text,
              fontSize: 20,
              fontWeight: 500,
              letterSpacing: -0.2,
              backgroundColor: 'transparent',
              placeholderColor: C.faint,
              caretColor: C.text,
            }}
          />
          <If when={query() !== '' && pastedText() === null && pastedImage() === null && droppedFiles().length === 0 && clipboardFiles().length === 0}>
            <View
              role="button"
              accessibilityLabel="清除"
              onPress={() => {
                query.set('')
                selected.set(0)
                syncFileHits('')
              }}
              hoverStyle={{ backgroundColor: C.hover }}
              style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 7, flexShrink: 0 }}
            >
              <Text style={{ color: C.dim, fontSize: 12 }}>清除</Text>
            </View>
          </If>
      </View>
      <View style={{ flex: 1, minHeight: 0 }}>{Results()}</View>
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
          height: 64,
          flexShrink: 0,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 20,
          ...(viewSearchBar() !== null ? { borderBottomWidth: 1, borderBottomColor: C.hairline } : {}),
        }}
      >
        <View
          onPress={closeRunning}
          hoverStyle={{ backgroundColor: C.hover }}
          accessibilityLabel="返回 Esc"
          role="button"
          style={{ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
        >
          {renderIcon('chevron-left', 20, C.dim, 2)}
        </View>
        <If
          when={viewSearchBar() !== null}
          else={
            <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text
                style={{ flexShrink: 1, minWidth: 0, color: C.text, fontSize: 20, fontWeight: 500, numberOfLines: 1, textOverflow: 'ellipsis' }}
              >
                {current.record.title}
              </Text>
              <If when={current.plugin.dev !== undefined}>
                <DevLabel />
              </If>
            </View>
          }
        >
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Input
              autoFocus
              ref={(node) => {
                refs.viewSearchInput = node ?? null
              }}
              value={viewSearchText()}
              onChange={({ value }) => viewSearchChanged(value)}
              onFocus={() => viewSearchFocused.set(true)}
              onBlur={() => viewSearchFocused.set(false)}
              onSubmit={() => {
                const primary = viewPrimaryAction()
                if (primary) viewActionTriggered(primary.index)
              }}
              placeholder={viewSearchBar()?.placeholder ?? current.record.title}
              testID="view-search-input"
              style={{
                flex: 1,
                minWidth: 0,
                color: C.text,
                fontSize: 18,
                fontWeight: 500,
                letterSpacing: -0.2,
                backgroundColor: 'transparent',
                placeholderColor: C.faint,
                caretColor: C.text,
              }}
            />
            <If when={Boolean(viewSearchBar()?.loading)}>
              <View style={{ flexShrink: 0 }}>
                {renderIcon('loader', 16, C.dim, 2)}
              </View>
            </If>
          </View>
        </If>
        <If when={viewFilter() !== null}>
          <View
            role="button"
            accessibilityLabel={viewFilter()?.tooltip ?? '筛选'}
            onPress={() => viewFilterOpen.set(!viewFilterOpen())}
            hoverStyle={{ backgroundColor: C.hover }}
            activeStyle={{ scale: 0.97 }}
            style={{
              height: 30,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 10,
              borderRadius: 8,
              backgroundColor: viewFilterOpen() ? C.hover : 'transparent',
              flexShrink: 0,
            }}
          >
            {renderIcon('list-filter', 14, C.dim, 1.8)}
            <Text style={{ color: C.text, fontSize: 13, fontWeight: 500 }}>{viewFilterLabel()}</Text>
            {renderIcon('chevron-down', 13, C.dim, 2)}
          </View>
        </If>
        <If when={viewSearchBar() === null && viewFilter() === null && viewActions().length === 0}>
          <Text
            onPress={() => {
              if (actionsOpen()) actionsOpen.set(false)
              else openActions(commandPanelSections(current))
            }}
            hoverStyle={{ opacity: 0.6 }}
            style={{ color: C.dim, fontSize: 12, flexShrink: 0 }}
          >
            操作 ⌘K
          </Text>
          <Text style={{ color: C.faint, fontSize: 11, flexShrink: 0 }}>{current.record.pluginName}</Text>
        </If>
        <If when={(viewSearchBar() !== null || viewFilter() !== null || viewActions().length > 0) && current.plugin.dev !== undefined}>
          <DevLabel />
        </If>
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
    </View>
  )
}
