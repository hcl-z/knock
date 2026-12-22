import { openUrl, Storage } from 'nsh'
import { checkForUpdate, downloadUpdate, installAndRestart, installOnQuit, shellInfo } from 'nsh/updater'
import {
  updateCurrentVersion,
  updateDownloaded,
  updateError,
  updateHasUpdate,
  updateNotesOpen,
  updatePhase,
  updateProgress,
  updateRelease,
  updateSpeed,
  type UpdateRelease,
} from './state'

const UPDATED_KEY = 'knock.updated'

const DEMO_CURRENT = '1.3.2'
const DEMO_RELEASE: UpdateRelease = {
  version: '1.4.0',
  size: '48.2 MB',
  date: '2026-03-18',
  notes: [
    '新增「窗口截图」命令,支持选择任意窗口',
    '剪贴板历史搜索速度提升 3 倍',
    'TinyPNG 支持批量转换为 WebP / AVIF',
    '修复深色模式下操作面板的对比度问题',
  ],
  url: '',
  canInstall: true,
}

let timers: ReturnType<typeof setTimeout>[] = []
let ticker: ReturnType<typeof setInterval> | null = null
let abort: AbortController | null = null
let preview = false

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function later(fn: () => void, ms: number) {
  timers.push(setTimeout(fn, ms))
}

function clearTimers() {
  for (const timer of timers) clearTimeout(timer)
  timers = []
  if (ticker) clearInterval(ticker)
  ticker = null
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

export async function checkForUpdates() {
  clearTimers()
  updateNotesOpen.set(false)
  const shell = shellInfo()
  preview = shell.version === null || shell.version === undefined
  updateCurrentVersion.set(shell.version ?? DEMO_CURRENT)
  if (!preview) {
    const updated = await Storage.getItem(UPDATED_KEY).catch(() => null)
    if (updated !== null && updated === shell.version) {
      await Storage.removeItem(UPDATED_KEY).catch(() => {})
      updateHasUpdate.set(false)
      updateDownloaded.set(false)
      updatePhase.set('done')
      later(() => {
        if (updatePhase() === 'done') updatePhase.set('idle')
      }, 6000)
      return
    }
  }
  updatePhase.set('checking')
  if (preview) {
    await wait(1300)
    if (updatePhase() !== 'checking') return
    updateHasUpdate.set(true)
    updateRelease.set(DEMO_RELEASE)
    updatePhase.set('available')
    return
  }
  try {
    const found = await checkForUpdate({ locale: 'zh-CN' })
    if (updatePhase() !== 'checking') return
    if (!found) {
      updateHasUpdate.set(false)
      updatePhase.set('uptodate')
      later(() => {
        if (updatePhase() === 'uptodate') updatePhase.set('idle')
      }, 2600)
      return
    }
    updateHasUpdate.set(true)
    updateRelease.set({
      version: found.version,
      size: '',
      date: '',
      notes: found.notes ? found.notes.split('\n').map((line) => line.trim()).filter(Boolean) : [],
      url: found.url,
      canInstall: found.canInstall,
    })
    updatePhase.set('available')
  } catch {
    updatePhase.set('idle')
  }
}

function startDemoDownload() {
  let progress = 0
  ticker = setInterval(() => {
    progress = Math.min(100, progress + 1.2 + Math.random() * 3)
    updateProgress.set(progress)
    updateSpeed.set(2.2 + Math.random() * 2.6)
    if (progress >= 100) {
      if (ticker) clearInterval(ticker)
      ticker = null
      updateDownloaded.set(true)
      later(() => {
        if (updatePhase() === 'downloading') updatePhase.set('ready')
      }, 250)
    }
  }, 120)
}

export function downloadUpdateNow() {
  const phase = updatePhase()
  if (phase !== 'available' && phase !== 'error') return
  const release = updateRelease()
  if (!preview && release && !release.canInstall) {
    if (release.url) void openUrl(release.url).catch(() => {})
    dismissUpdate()
    return
  }
  clearTimers()
  updateNotesOpen.set(false)
  updateProgress.set(0)
  updateSpeed.set(0)
  updateError.set('')
  updatePhase.set('downloading')
  if (preview) {
    startDemoDownload()
    return
  }
  const controller = new AbortController()
  abort = controller
  let lastReceived = 0
  let lastAt = Date.now()
  downloadUpdate(
    ({ received, total }) => {
      if (!total) return
      updateProgress.set(Math.max(0, Math.min(100, (received / total) * 100)))
      const now = Date.now()
      const elapsed = (now - lastAt) / 1000
      if (elapsed > 0.05) {
        updateSpeed.set((received - lastReceived) / elapsed / (1024 * 1024))
        lastReceived = received
        lastAt = now
      }
    },
    { signal: controller.signal },
  )
    .then(() => {
      if (controller.signal.aborted) return
      updateDownloaded.set(true)
      updatePhase.set('ready')
    })
    .catch((error) => {
      if (controller.signal.aborted) return
      updateError.set(messageOf(error))
      updatePhase.set('error')
    })
}

export function cancelUpdateDownload() {
  clearTimers()
  abort?.abort()
  abort = null
  updateProgress.set(0)
  updateSpeed.set(0)
  updatePhase.set('available')
}

export function installUpdate() {
  if (updatePhase() !== 'ready') return
  clearTimers()
  updatePhase.set('installing')
  if (preview) {
    later(() => {
      if (updatePhase() === 'installing') updatePhase.set('restarting')
    }, 1400)
    later(() => {
      updateCurrentVersion.set(updateRelease()?.version ?? DEMO_CURRENT)
      updateHasUpdate.set(false)
      updateDownloaded.set(false)
      updatePhase.set('done')
    }, 2900)
    later(() => {
      if (updatePhase() === 'done') updatePhase.set('idle')
    }, 6000)
    return
  }
  void (async () => {
    try {
      await installOnQuit()
      updatePhase.set('restarting')
      await Storage.setItem(UPDATED_KEY, updateRelease()?.version ?? '')
      await installAndRestart()
    } catch (error) {
      updateError.set(messageOf(error))
      updatePhase.set('error')
    }
  })()
}

export function dismissUpdate() {
  clearTimers()
  abort?.abort()
  abort = null
  updateNotesOpen.set(false)
  if (updatePhase() === 'error') {
    updateProgress.set(0)
    updateSpeed.set(0)
  }
  updatePhase.set('idle')
}

export function toggleUpdateNotes() {
  updateNotesOpen.set(!updateNotesOpen())
}

export function closeUpdateNotes() {
  updateNotesOpen.set(false)
}

export function runUpdatePrimaryAction() {
  const phase = updatePhase()
  if (phase === 'available') downloadUpdateNow()
  else if (phase === 'ready') installUpdate()
  else if (phase === 'error') downloadUpdateNow()
}
