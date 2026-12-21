import { signal, Storage, Clipboard, Picker, openUrl } from 'nsh'
import { readFile, readdir, stat } from 'fs/promises'
import { basename, dirname, join } from 'path'
import { commandContext } from '../../../lib/plugin-sdk'
import { compressImage } from './api'
import { FORMATS, IMAGE_EXTENSIONS, MIME_EXT, formatBytes, imageReg, mimeOf, resolveTargets } from './formats'
import {
  SCAN_LIMIT,
  defaultOutputDir,
  expandPath,
  pathExists,
  removeFile,
  saveFile,
  scanFolder,
} from './files'
import {
  COLOR,
  COMMAND_FORMATS,
  CONVERT_OPTIONS,
  TOAST_STYLE,
  CONSENT_KEY,
  LARGE_BATCH,
  type Batch,
  type ButtonKind,
  type ConfirmAction,
  type DialogButton,
  type DialogState,
  type DropEvent,
  type Item,
  type NewEntry,
  type ToastKind,
  type ToastState,
} from './model'

export const context = commandContext()
export const outputDirPref = String(context.preferences.outputDir ?? '~/Downloads/TinyPNG')
export const batches = signal<Batch[]>([])
export const active = signal(0)
export const dialog = signal<DialogState | null>(null)
export const toast = signal<ToastState | null>(null)
export const dragging = signal(false)

export const controllers = new Map<number, AbortController>()
export let nextId = 1
export let dragCount = 0
export let lastDropAt = 0
export let toastTimer: number | null = null
export let toastSeq = 0
export let dialogChain: Promise<unknown> = Promise.resolve()

export class Queue {
  private list: Promise<void>[] = []
  private max: number
  constructor(max: number) {
    this.max = max
  }
  async push(task: () => Promise<void>) {
    const promise = task()
    promise.finally(() => {
      const index = this.list.indexOf(promise)
      if (index >= 0) this.list.splice(index, 1)
    })
    this.list.push(promise)
    if (this.list.length >= this.max) await Promise.race([...this.list])
  }
  async finish() {
    await Promise.all(this.list)
  }
}

export function showToast(kind: ToastKind, text: string) {
  if (toastTimer !== null) clearTimeout(toastTimer)
  const entry: ToastState = { kind, text, id: ++toastSeq }
  toast.set(entry)
  toastTimer = setTimeout(() => {
    const current = toast()
    if (current && current.id === entry.id) toast.set(null)
  }, 3000)
}

export function enqueueDialog<T>(open: () => Promise<T>): Promise<T> {
  const next = dialogChain.then(open, open)
  dialogChain = next.then(
    () => undefined,
    () => undefined,
  )
  return next
}

export function showConfirm(options: {
  title?: string
  message?: string
  confirmLabel: string
  cancelLabel: string
}): Promise<ConfirmAction> {
  return enqueueDialog(
    () =>
      new Promise<ConfirmAction>((resolve) => {
        const finish = (action: ConfirmAction) => {
          dialog.set(null)
          resolve(action)
        }
        dialog.set({
          title: options.title ?? '',
          message: options.message,
          buttons: [
            { label: options.cancelLabel, kind: 'default', onPress: () => finish('cancel') },
            { label: options.confirmLabel, kind: 'primary', onPress: () => finish('confirm') },
          ],
          close: () => finish('close'),
        })
      }),
  )
}

export function showAlert(options: { title: string; lines: string[]; confirmLabel: string }): Promise<void> {
  return enqueueDialog(
    () =>
      new Promise<void>((resolve) => {
        const finish = () => {
          dialog.set(null)
          resolve()
        }
        dialog.set({
          title: options.title,
          lines: options.lines,
          buttons: [{ label: options.confirmLabel, kind: 'primary', onPress: finish }],
          close: finish,
        })
      }),
  )
}

export function ensureConsent(): Promise<boolean> {
  return enqueueDialog(async () => {
    try {
      const stored = await Storage.getItem(CONSENT_KEY)
      if (stored) return true
    } catch {}
    const action = await new Promise<ConfirmAction>((resolve) => {
      const finish = (value: ConfirmAction) => {
        dialog.set(null)
        resolve(value)
      }
      dialog.set({
        title: '隐私提示',
        consent: true,
        buttons: [
          { label: '取消', kind: 'default', onPress: () => finish('cancel') },
          { label: '同意并压缩', kind: 'primary', onPress: () => finish('confirm') },
        ],
        close: () => finish('close'),
      })
    })
    if (action !== 'confirm') return false
    try {
      await Storage.setItem(CONSENT_KEY, String(Date.now()))
    } catch {}
    return true
  })
}

export function activeIndex(): number {
  const list = batches()
  if (!list.length) return 0
  const idx = active()
  if (idx < 0) return 0
  return idx > list.length - 1 ? list.length - 1 : idx
}

export function currentBatch(): Batch | undefined {
  const list = batches()
  if (!list.length) return undefined
  return list[activeIndex()]
}

export function getBatch(date: number): Batch | undefined {
  return batches().find((batch) => batch.date === date)
}

export function getItem(date: number, id: number): Item | undefined {
  return getBatch(date)?.items.find((item) => item.id === id)
}

export function patchItem(date: number, id: number, next: Partial<Item>) {
  batches.update((list) =>
    list.map((batch) =>
      batch.date === date
        ? { ...batch, items: batch.items.map((item) => (item.id === id ? { ...item, ...next } : item)) }
        : batch,
    ),
  )
}

export function nextDate(): number {
  let date = Date.now()
  const used = new Set(batches().map((batch) => batch.date))
  while (used.has(date)) date += 1
  return date
}

export function batchOutputDir(date: number): string {
  const raw = outputDirPref.trim() || defaultOutputDir()
  const root = expandPath(raw) || defaultOutputDir()
  const d = new Date(date)
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}-${String(d.getMilliseconds()).padStart(3, '0')}`
  return join(root, stamp)
}

export function makeThumb(bytes: Uint8Array, mime: string): string | null {
  try {
    return URL.createObjectURL(new Blob([bytes], { type: mime }))
  } catch {
    return null
  }
}

export function createPlaceholder(convert: string | null) {
  const date = nextDate()
  batches.update((list) => [...list, { date, outputDir: '', convert, started: false, items: [] }])
  active.set(batches().length - 1)
}

export function makeBatch(entries: NewEntry[], convert: string | null): Batch {
  const date = nextDate()
  const outputDir = batchOutputDir(date)
  const items: Item[] = entries.map((entry) => {
    const mime = mimeOf(entry.name) ?? 'application/octet-stream'
    return {
      id: nextId++,
      name: entry.name,
      sourcePath: entry.sourcePath,
      bytes: entry.bytes,
      mime,
      size: entry.size,
      outputPath: '',
      conflict: '',
      compressed: null,
      progress: 0,
      canceled: false,
      replaced: false,
      error: false,
      msg: '',
      previewFailed: false,
      thumbUrl: makeThumb(entry.bytes, mime),
    }
  })
  return { date, outputDir, convert, started: false, items }
}

export function setConvert(mime: string | null) {
  const batch = currentBatch()
  if (!batch) return
  batches.update((list) => list.map((item) => (item.date === batch.date ? { ...item, convert: mime } : item)))
}

export function closeTab(idx: number) {
  const list = batches()
  if (idx < 0 || idx >= list.length) return
  const next = list.filter((_, i) => i !== idx)
  if (!next.length) {
    batches.set([])
    createPlaceholder(null)
    return
  }
  const current = activeIndex()
  let nextActive = current
  if (idx < nextActive) nextActive -= 1
  if (nextActive > next.length - 1) nextActive = next.length - 1
  if (nextActive < 0) nextActive = 0
  batches.set(next)
  active.set(nextActive)
}

export function fromNow(date: number): string {
  const diff = Math.max(0, Date.now() - date)
  const seconds = Math.floor(diff / 1000)
  if (seconds < 5) return '不到 5 秒前'
  if (seconds < 10) return '不到 10 秒前'
  if (seconds < 60) return `${seconds} 秒前`
  const minutes = Math.floor(diff / 60000)
  if (minutes < 2) return '1 分钟前'
  if (minutes < 45) return `${minutes} 分钟前`
  if (minutes < 90) return '大约 1 小时前'
  const hours = Math.floor(diff / 3600000)
  if (hours < 24) return `大约 ${hours} 小时前`
  const days = Math.floor(diff / 86400000)
  if (days < 2) return '1 天前'
  if (days < 30) return `${days} 天前`
  const months = Math.floor(days / 30)
  if (months < 2) return '大约 1 个月前'
  if (months < 12) return `${months} 个月前`
  const years = Math.floor(days / 365)
  if (years < 2) return '大约 1 年前'
  if (years < 3) return '大约 2 年前'
  if (years < 5) return `${years} 年前`
  return `超过 ${years} 年前`
}

export function tabLabel(batch: Batch, idx: number, total: number): string {
  if (!batch.items.length) return '新批次'
  if (idx === total - 1) return fromNow(batch.date)
  return `${fromNow(batch.date)} - ${batch.items.length}张`
}

export function pathFromUri(uri: string): string | null {
  if (uri.startsWith('file://')) {
    let raw = uri.slice(7)
    if (raw.startsWith('localhost/')) raw = raw.slice(9)
    try {
      return decodeURIComponent(raw)
    } catch {
      return raw
    }
  }
  if (uri.startsWith('/')) return uri
  return null
}

export async function collectPaths(paths: string[]): Promise<NewEntry[]> {
  const clean = paths.filter(Boolean)
  if (clean.length > SCAN_LIMIT) {
    showToast('info', `单次最多处理 ${SCAN_LIMIT} 张，请分批`)
    return []
  }
  const entries: NewEntry[] = []
  let overLimit = false
  const addImage = async (img: string, name: string) => {
    const dup = entries.find((item) => item.sourcePath === img || item.name === name)
    if (dup) {
      if (dup.sourcePath !== img) showToast('info', `此文件名已被占用：“${name}” 跳过处理`)
      return
    }
    try {
      const bytes = await readFile(img)
      entries.push({ name, sourcePath: img, bytes, size: bytes.length })
    } catch {}
  }
  for (const raw of clean) {
    try {
      const info = await stat(raw)
      if (info.isFile()) {
        if (imageReg.test(raw)) await addImage(raw, basename(raw))
        continue
      }
      if (!info.isDirectory()) continue
      const scanned = await scanFolder(raw, (name) => imageReg.test(name))
      if (scanned.overLimit) {
        overLimit = true
        showToast('info', `「${basename(raw)}」目录过大，已跳过`)
        continue
      }
      for (const file of scanned.files) {
        await addImage(file.path, `${basename(raw)}/${file.name}`)
      }
    } catch {}
  }
  if (entries.length > SCAN_LIMIT) {
    showToast('info', `单次最多处理 ${SCAN_LIMIT} 张，请分批`)
    return []
  }
  if (clean.length && !entries.length && !overLimit) showToast('info', '未找到可压缩的图片')
  return entries
}

export async function pickImages() {
  let picked
  try {
    picked = await Picker.pickFiles({
      multiple: true,
      limit: SCAN_LIMIT,
      filters: [{ name: '图片', extensions: IMAGE_EXTENSIONS }],
    })
  } catch (error) {
    showToast('error', error instanceof Error ? error.message : String(error))
    return
  }
  if (!picked.length) return
  if (picked.length > SCAN_LIMIT) {
    showToast('info', `单次最多处理 ${SCAN_LIMIT} 张，请分批`)
    return
  }
  const entries: NewEntry[] = []
  for (const file of picked) {
    const name = file.relativePath || file.name
    if (!imageReg.test(name)) continue
    if (!file.file) continue
    const dup = entries.find((item) => item.name === name)
    if (dup) {
      showToast('info', `此文件名已被占用：“${name}” 跳过处理`)
      continue
    }
    try {
      const bytes = await file.file.bytes()
      entries.push({ name, sourcePath: null, bytes, size: bytes.length })
    } catch {}
  }
  if (entries.length > SCAN_LIMIT) {
    showToast('info', `单次最多处理 ${SCAN_LIMIT} 张，请分批`)
    return
  }
  if (!entries.length) {
    showToast('info', '未找到可压缩的图片')
    return
  }
  await addEntries(entries)
}

export async function addEntries(entries: NewEntry[], override?: string | null) {
  if (entries.length > LARGE_BATCH) {
    const action = await showConfirm({
      message: `当前文件超过${LARGE_BATCH}个可能会压缩失败！`,
      confirmLabel: '继续',
      cancelLabel: '放弃',
    })
    if (action !== 'confirm') return
  }
  const list = batches()
  const idx = activeIndex()
  const activeBatch = list[idx]
  if (!entries.length) {
    if (override === undefined) return
    const emptyIdx = list.findIndex((batch) => !batch.items.length)
    if (emptyIdx < 0) createPlaceholder(override)
    else {
      batches.update((all) =>
        all.map((batch, i) => (i === emptyIdx ? { ...batch, convert: override } : batch)),
      )
      active.set(emptyIdx)
    }
    return
  }
  const convertMime = override !== undefined ? override : (activeBatch?.convert ?? null)
  const batch = makeBatch(entries, convertMime)
  if (activeBatch && !activeBatch.items.length) {
    batches.update((all) => all.map((item, i) => (i === idx ? batch : item)))
  } else {
    batches.update((all) => [...all, batch])
    active.set(batches().length - 1)
  }
  void startBatch(batch.date)
}

export async function handleDrop(e: DropEvent) {
  const paths = (e.uris ?? []).map(pathFromUri).filter((path): path is string => Boolean(path))
  let entries: NewEntry[] = []
  if (paths.length) entries = await collectPaths(paths)
  else if (e.files?.length) {
    for (const file of e.files) {
      if (!file.file || !imageReg.test(file.name)) continue
      const dup = entries.find((item) => item.name === file.name)
      if (dup) continue
      try {
        const bytes = await file.file.bytes()
        entries.push({ name: file.name, sourcePath: null, bytes, size: bytes.length })
      } catch {}
    }
  }
  if (entries.length) await addEntries(entries)
}

export async function startBatch(date: number) {
  const batch = getBatch(date)
  if (!batch || batch.started) return
  if (batch.items.every((item) => item.outputPath || item.conflict)) return
  batches.update((all) => all.map((item) => (item.date === date ? { ...item, started: true } : item)))
  const allowed = await ensureConsent()
  if (!allowed) {
    if (!getBatch(date)) return
    batches.update((all) =>
      all.map((item) =>
        item.date === date ? { ...item, items: item.items.map((it) => ({ ...it, canceled: true })) } : item,
      ),
    )
    return
  }
  const current = getBatch(date)
  if (!current) return
  const { targets, conflicts } = resolveTargets(
    current.items.map((item) => item.name),
    current.convert,
  )
  if (conflicts.size > 0) {
    void showAlert({ title: '文件名冲突', lines: Array.from(conflicts.values()), confirmLabel: '知道了' })
  }
  batches.update((all) =>
    all.map((item) => {
      if (item.date !== date) return item
      return {
        ...item,
        items: item.items.map((it, i) => {
          if (it.outputPath || it.conflict) return it
          if (conflicts.has(i)) return { ...it, conflict: conflicts.get(i) ?? '' }
          return { ...it, outputPath: join(item.outputDir, targets[i]) }
        }),
      }
    }),
  )
  const updated = getBatch(date)
  if (!updated) return
  const queue = new Queue(3)
  for (const item of updated.items) {
    if (item.conflict || !item.outputPath) continue
    await queue.push(async () => {
      const fresh = getItem(date, item.id)
      if (!fresh || fresh.canceled) return
      await compressOne(date, item.id)
    })
  }
  await queue.finish()
}

export async function compressOne(date: number, id: number) {
  const item = getItem(date, id)
  const batch = getBatch(date)
  if (!item || !batch || !item.outputPath) return
  const ac = new AbortController()
  controllers.set(id, ac)
  try {
    patchItem(date, id, { progress: 0.02, canceled: false, error: false, msg: '' })
    const result = await compressImage({
      bytes: item.bytes,
      mime: item.mime,
      convert: batch.convert,
      signal: ac.signal,
      onProgress: (progress) => patchItem(date, id, { progress: Math.min(progress, 0.99) }),
    })
    await saveFile(item.outputPath, result.bytes)
    patchItem(date, id, { compressed: result.size, progress: 1 })
  } catch (error) {
    if (ac.signal.aborted) patchItem(date, id, { canceled: true })
    else patchItem(date, id, { error: true, msg: error instanceof Error ? error.message : String(error) })
  } finally {
    controllers.delete(id)
  }
}

export function cancelItem(date: number, id: number) {
  controllers.get(id)?.abort()
  patchItem(date, id, { canceled: true })
}

export async function retryFailed(date: number) {
  const batch = getBatch(date)
  if (!batch) return
  const ids = batch.items.filter((item) => item.error).map((item) => item.id)
  const queue = new Queue(3)
  for (const id of ids) await queue.push(() => compressOne(date, id))
  await queue.finish()
}

export function copyItem(date: number, id: number) {
  const item = getItem(date, id)
  if (!item || item.progress < 1 || !item.outputPath) return
  void (async () => {
    try {
      const bytes = await readFile(item.outputPath)
      const mime = mimeOf(item.outputPath) ?? item.mime
      const dataUrl = `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`
      await Clipboard.writeImage(dataUrl)
      showToast('success', '复制成功！')
    } catch {
      showToast('error', '复制失败！')
    }
  })()
}

export function copyAll(date: number) {
  void (async () => {
    const batch = getBatch(date)
    if (!batch) return
    try {
      const names = await readdir(batch.outputDir)
      const files = names.map((name) => join(batch.outputDir, name))
      if (!files.length) throw new Error('empty')
      await Clipboard.writeText(files.join('\n'))
      showToast('success', '复制成功！')
    } catch {
      showToast('error', '复制失败！')
    }
  })()
}

export async function replaceImages(date: number, items: Item[]) {
  if (!items.length) return
  if (items.some((item) => !item.sourcePath)) {
    showToast('error', '无法定位原文件')
    return
  }
  const existing: Record<number, string> = {}
  for (let i = 0; i < items.length; i++) {
    const source = items[i].sourcePath as string
    const target = join(dirname(source), basename(items[i].outputPath))
    if (target !== source && (await pathExists(target))) existing[i] = basename(target)
  }
  let selected = items
  let skipped = 0
  const existingCount = Object.keys(existing).length
  if (existingCount) {
    const single = items.length === 1
    const action = await showConfirm({
      message: single
        ? `目标文件夹已存在 ${Object.values(existing)[0]}，覆盖将替换它并删除原图，跳过则不做修改。`
        : `有 ${existingCount} 个产物与目标目录里已有的文件同名：${Object.values(existing).join('、')}。全部覆盖将替换这些文件，全部跳过则保留原样。`,
      confirmLabel: single ? '覆盖' : '全部覆盖',
      cancelLabel: single ? '跳过' : '全部跳过',
    })
    if (action === 'close') return
    if (action !== 'confirm') {
      selected = items.filter((_, i) => !(i in existing))
      skipped = existingCount
      if (!selected.length) {
        showToast('info', '已跳过')
        return
      }
    }
  }
  const converted = selected.filter(
    (item) => mimeOf(basename(item.outputPath)) !== mimeOf(basename(item.sourcePath as string)),
  ).length
  const message = converted
    ? `将覆盖 ${selected.length} 个文件，其中 ${converted} 个已转换格式，原文件将被删除，不可还原！`
    : `将覆盖 ${selected.length} 个文件，原文件将被替换，不可还原！`
  const action = await showConfirm({ message, confirmLabel: '确认', cancelLabel: '取消' })
  if (action !== 'confirm') return
  try {
    for (const item of selected) {
      const source = item.sourcePath as string
      const target = join(dirname(source), basename(item.outputPath))
      const bytes = await readFile(item.outputPath)
      await saveFile(target, bytes)
      if (target !== source) await removeFile(source)
    }
    for (const item of selected) patchItem(date, item.id, { replaced: true })
    showToast(
      'success',
      skipped ? `已覆盖 ${selected.length} 个，跳过 ${skipped} 个同名文件` : '覆盖成功！',
    )
  } catch (error) {
    showToast('error', error instanceof Error ? error.message : String(error))
  }
}

export function handleReplace(date: number, id: number) {
  const item = getItem(date, id)
  if (!item || item.progress < 1 || item.replaced) return
  void replaceImages(date, [item])
}

export function handleReplaceAll(date: number) {
  const batch = getBatch(date)
  if (!batch) return
  const items = batch.items.filter((item) => item.progress === 1 && !item.replaced)
  void replaceImages(date, items)
}

export function openLink(url: string) {
  void openUrl(url).catch(() => {})
}

export function dragEnter() {
  dragCount += 1
  dragging.set(true)
}

export function dragLeave() {
  dragCount = Math.max(0, dragCount - 1)
  if (dragCount === 0) dragging.set(false)
}

export function dropEvent(e: DropEvent) {
  const now = Date.now()
  if (now - lastDropAt < 100) return
  lastDropAt = now
  dragCount = 0
  dragging.set(false)
  void handleDrop(e)
}
