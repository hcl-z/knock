import { mount, Text, View, Scroll, Image } from 'nsh'
import { ICONS } from './icons'
import { FORMATS, MIME_EXT } from './formats'
import { expandPath } from './files'
import {
  COLOR,
  COMMAND_FORMATS,
  CONVERT_OPTIONS,
  TOAST_STYLE,
  type DropEvent,
} from './model'
import {
  active,
  activeIndex,
  addEntries,
  batches,
  closeTab,
  collectPaths,
  context,
  createPlaceholder,
  currentBatch,
  dialog,
  dragEnter,
  dragLeave,
  dragging,
  dropEvent,
  handleDrop,
  openLink,
  pickImages,
  setConvert,
  showToast,
  tabLabel,
  toast,
} from './state'
import { renderButton, renderFooter, renderRow } from './ui'

function TinyPng() {
  const drop = (e: DropEvent) => dropEvent(e)
  return (
    <View
      onFileDragEnter={dragEnter}
      onFileDragLeave={dragLeave}
      onFileDrop={drop}
      style={{
        flex: 1,
        backgroundColor: '#ffffff',
        position: 'relative',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <View style={{ height: 50, width: '100%', position: 'relative', backgroundColor: COLOR.fillLight }}>
        <Scroll horizontal scrollbar={false} style={{ height: 50, width: '100%' }}>
          <View style={{ height: 50, flexDirection: 'row', position: 'relative', paddingRight: 40 }}>
            {batches().map((batch, idx) => (
              <View
                onPress={() => active.set(idx)}
                style={{
                  width: 160,
                  height: 50,
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                <Text
                  style={{
                    fontSize: 14,
                    numberOfLines: 1,
                    color: idx === activeIndex() ? COLOR.activeTab : COLOR.textPrimary,
                    transitionProperty: 'colors',
                    transitionDuration: 300,
                  }}
                >
                  {tabLabel(batch, idx, batches().length)}
                </Text>
              </View>
            ))}
            {batches().map((batch, idx) =>
              !batch.items.length && batches().length > 1 ? (
                <View
                  onPress={() => closeTab(idx)}
                  hoverStyle={{ backgroundColor: COLOR.fillLight }}
                  style={{
                    position: 'absolute',
                    left: idx * 160 + 142,
                    top: 4,
                    width: 14,
                    height: 14,
                    borderRadius: 7,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Image
                    src={ICONS.x}
                    style={{ width: 10, height: 10, tintColor: COLOR.textSecondary }}
                    hoverStyle={{ tintColor: COLOR.danger }}
                  />
                </View>
              ) : null,
            )}
            <View
              style={{
                position: 'absolute',
                left: 0,
                bottom: 0,
                width: 160,
                height: 2,
                backgroundColor: COLOR.activeTab,
                transform: `translateX(${activeIndex() * 160}px)`,
                transitionProperty: 'transform',
                transitionDuration: 300,
                transitionTimingFunction: 'ease-in-out',
              }}
            />
          </View>
        </Scroll>
        <View
          onPress={() => createPlaceholder(null)}
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            width: 40,
            height: 50,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: COLOR.fillLight,
          }}
        >
          <Text hoverStyle={{ color: COLOR.primary }} style={{ fontSize: 16, color: COLOR.textSecondary }}>
            +
          </Text>
        </View>
      </View>

      {currentBatch() ? (
        currentBatch()!.items.length === 0 ? (
          <View
            onFileDragEnter={dragEnter}
            onFileDragLeave={dragLeave}
            onFileDrop={drop}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}
          >
            <View
              onPress={() => void pickImages()}
              hoverStyle={{ borderColor: COLOR.primary }}
              style={{
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: COLOR.border,
                borderRadius: 8,
                padding: 16,
                transitionProperty: 'colors',
                transitionDuration: 300,
              }}
            >
              <Image
                src={ICONS.cloud_upload}
                hoverStyle={{ tintColor: COLOR.primary }}
                style={{ width: 60, height: 60, tintColor: COLOR.textRegular }}
              />
            </View>
            <Text style={{ fontSize: 14, color: COLOR.textRegular }}>拖放图片或文件夹至此，或点击上传</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {CONVERT_OPTIONS.map((option) => {
                const selected = (currentBatch()?.convert ?? null) === option.value
                return (
                  <View
                    onPress={() => setConvert(option.value)}
                    style={{
                      height: 30,
                      borderRadius: 15,
                      paddingHorizontal: 16,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: selected ? COLOR.primary : COLOR.fillDark,
                      transitionProperty: 'colors',
                      transitionDuration: 300,
                    }}
                  >
                    <Text
                      hoverStyle={selected ? undefined : { color: COLOR.primary }}
                      style={{ fontSize: 14, color: selected ? '#ffffff' : COLOR.textSecondary }}
                    >
                      {option.label}
                    </Text>
                  </View>
                )
              })}
            </View>
          </View>
        ) : (
          <View
            onFileDragEnter={dragEnter}
            onFileDragLeave={dragLeave}
            onFileDrop={drop}
            style={{ flex: 1, flexDirection: 'column', overflow: 'hidden' }}
          >
            <Scroll scrollbar={false} style={{ flex: 1 }}>
              <View style={{ paddingBottom: 10 }}>
                {currentBatch()!.items.map((item, idx) => renderRow(currentBatch()!.date, item, idx))}
              </View>
            </Scroll>
            {renderFooter(currentBatch()!.date, currentBatch()!.items)}
          </View>
        )
      ) : null}

      {dragging() ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            zIndex: 3,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 16,
            backgroundColor: 'rgba(255,255,255,0.9)',
            pointerEvents: 'none',
          }}
        >
          <Image src={ICONS.cloud_upload} style={{ width: 60, height: 60, tintColor: COLOR.textPrimary }} />
          <Text style={{ fontSize: 14, color: COLOR.textPrimary }}>
            {`松手压缩此图片${
              FORMATS.find((format) => format.mime === currentBatch()?.convert)?.label
                ? `，将转换为 ${FORMATS.find((format) => format.mime === currentBatch()?.convert)?.label}`
                : ''
            }`}
          </Text>
        </View>
      ) : null}

      {dialog() ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            zIndex: 1000,
            backgroundColor: 'rgba(0,0,0,0.5)',
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 16,
          }}
        >
          <View
            style={{
              width: 420,
              backgroundColor: '#ffffff',
              borderRadius: 4,
              padding: 15,
              position: 'relative',
              boxShadow: '0 2px 12px 0 rgba(0,0,0,0.1)',
            }}
          >
            {dialog()!.title ? (
              <Text
                style={{
                  fontSize: 18,
                  lineHeight: 24,
                  color: COLOR.textPrimary,
                  paddingRight: 24,
                  marginBottom: 10,
                }}
              >
                {dialog()!.title}
              </Text>
            ) : null}
            <View
              onPress={() => dialog()?.close()}
              style={{
                position: 'absolute',
                right: 10,
                top: 10,
                width: 28,
                height: 28,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Image src={ICONS.x} style={{ width: 16, height: 16, tintColor: COLOR.textSecondary }} />
            </View>
            <View style={{ marginTop: dialog()!.title ? 0 : 6 }}>
              {dialog()!.consent ? (
                <Text style={{ fontSize: 14, lineHeight: 24, color: COLOR.textRegular }}>
                  {'压缩需将原图上传至 tinypng.com 由其服务器处理（'}
                  <Text onPress={() => openLink('https://tinypng.com/privacy')} style={{ color: COLOR.primary }}>
                    隐私政策
                  </Text>
                  {'）。压缩结果仅保存在你的电脑本地，是否继续？'}
                </Text>
              ) : null}
              {dialog()!.message ? (
                <Text style={{ fontSize: 14, lineHeight: 24, color: COLOR.textRegular }}>
                  {dialog()!.message}
                </Text>
              ) : null}
              {dialog()!.lines?.map((line, idx) => (
                <Text style={{ fontSize: 14, lineHeight: 24, color: COLOR.textRegular }}>
                  {line}
                </Text>
              ))}
            </View>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'flex-end',
                alignItems: 'center',
                paddingTop: 15,
              }}
            >
              {dialog()!.buttons.map((button, idx) => (
                <View style={{ marginLeft: idx > 0 ? 10 : 0 }}>
                  {renderButton(button.kind, button.label, false, 0, button.onPress)}
                </View>
              ))}
            </View>
          </View>
        </View>
      ) : null}

      {toast() ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 16,
            zIndex: 3000,
            alignItems: 'center',
            pointerEvents: 'none',
          }}
        >
          <View
            style={{
              minWidth: 380,
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: 15,
              paddingLeft: 20,
              paddingRight: 15,
              borderRadius: 4,
              borderWidth: 1,
              backgroundColor: TOAST_STYLE[toast()!.kind].bg,
              borderColor: TOAST_STYLE[toast()!.kind].border,
              boxShadow: '0 2px 12px 0 rgba(0,0,0,0.1)',
            }}
          >
            <Image
              src={TOAST_STYLE[toast()!.kind].icon}
              style={{ width: 16, height: 16, tintColor: TOAST_STYLE[toast()!.kind].color, marginRight: 8 }}
            />
            <Text style={{ fontSize: 14, color: TOAST_STYLE[toast()!.kind].color }}>{toast()!.text}</Text>
          </View>
        </View>
      ) : null}
    </View>
  )
}

const initialFormat = COMMAND_FORMATS[context.commandName] ?? null
createPlaceholder(initialFormat)
const initialPath = String(context.arguments.path ?? '').trim()
const trigger = context.trigger
const triggerPaths: string[] = []
if (trigger?.type === 'files') {
  for (const file of trigger.files) if (file.path) triggerPaths.push(file.path)
} else if (trigger?.type === 'image' && trigger.image.path) {
  triggerPaths.push(trigger.image.path)
}
if (initialPath || triggerPaths.length > 0) {
  const lines = initialPath
    ? initialPath
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map(expandPath)
    : triggerPaths
  void (async () => {
    const entries = await collectPaths(lines)
    if (entries.length) await addEntries(entries, initialFormat ?? undefined)
  })()
} else if (trigger?.type === 'image' && trigger.image.url) {
  const imageUrl = trigger.image.url
  void (async () => {
    try {
      const response = await fetch(imageUrl)
      const buffer = new Uint8Array(await response.arrayBuffer())
      const mime = trigger.image.type ?? 'image/png'
      const entries = [{ name: `image${MIME_EXT[mime] ?? '.png'}`, sourcePath: null, bytes: buffer, size: buffer.length }]
      await addEntries(entries, initialFormat ?? undefined)
    } catch {
      showToast('error', '无法读取图片')
    }
  })()
}

mount(TinyPng)
