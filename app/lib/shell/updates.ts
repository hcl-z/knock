import { openUrl } from 'nsh'
import {
  checkForPackage,
  checkForUpdate,
  downloadPackage,
  downloadUpdate,
  installAndRestart,
  installOnQuit,
  restartToPackage,
  runningPackage,
  shellInfo,
} from 'nsh/updater'
import {
  updateCurrentVersion,
  updateError,
  updateNotesOpen,
  updatePhase,
  updateProgress,
  updateRelease,
} from './state'

let timers: ReturnType<typeof setTimeout>[] = []
let abort: AbortController | null = null
let kind: 'package' | 'app' = 'app'
let token = 0

function later(fn: () => void, ms: number) {
  timers.push(setTimeout(fn, ms))
}

function clearTimers() {
  for (const timer of timers) clearTimeout(timer)
  timers = []
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

function splitNotes(notes: string | null | undefined) {
  return notes ? notes.split('\n').map((line) => line.trim()).filter(Boolean) : []
}

function formatSize(bytes: number | null | undefined) {
  if (!bytes) return ''
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export async function checkForUpdates(manual = false) {
  clearTimers()
  updateNotesOpen.set(false)
  const version = runningPackage()?.version ?? shellInfo().version ?? ''
  updateCurrentVersion.set(version)
  if (!version) return
  if (manual) updatePhase.set('checking')
  try {
    const pkg = await checkForPackage()
    if (manual && updatePhase() !== 'checking') return
    if (pkg) {
      kind = 'package'
      updateRelease.set({
        version: pkg.version,
        size: formatSize(pkg.size),
        date: '',
        notes: splitNotes(pkg.notes),
        url: '',
        canInstall: true,
      })
      updatePhase.set('available')
      return
    }
    const found = await checkForUpdate({ locale: 'zh-CN' })
    if (manual && updatePhase() !== 'checking') return
    if (!found) {
      if (manual) {
        updatePhase.set('uptodate')
        later(() => {
          if (updatePhase() === 'uptodate') updatePhase.set('idle')
        }, 2600)
      }
      return
    }
    kind = 'app'
    updateRelease.set({
      version: found.version,
      size: '',
      date: '',
      notes: splitNotes(found.notes),
      url: found.url,
      canInstall: found.canInstall,
    })
    updatePhase.set('available')
  } catch {
    updatePhase.set('idle')
  }
}

export function downloadUpdateNow() {
  const phase = updatePhase()
  if (phase !== 'available' && phase !== 'error') return
  const release = updateRelease()
  if (kind === 'app' && release && !release.canInstall) {
    if (release.url) void openUrl(release.url).catch(() => {})
    dismissUpdate()
    return
  }
  clearTimers()
  updateNotesOpen.set(false)
  updateProgress.set(0)
  updateError.set('')
  updatePhase.set('downloading')
  const mine = ++token
  const onProgress = ({ received, total }: { received: number; total?: number | null }) => {
    if (mine !== token || !total) return
    updateProgress.set(Math.max(0, Math.min(100, (received / total) * 100)))
  }
  const done = () => {
    if (mine !== token) return
    updatePhase.set('ready')
  }
  const fail = (error: unknown) => {
    if (mine !== token) return
    updateError.set(messageOf(error))
    updatePhase.set('error')
  }
  if (kind === 'package') {
    downloadPackage(onProgress).then(done).catch(fail)
    return
  }
  const controller = new AbortController()
  abort = controller
  downloadUpdate(onProgress, { signal: controller.signal })
    .then(done)
    .catch((error) => {
      if (!controller.signal.aborted) fail(error)
    })
}

export function cancelUpdateDownload() {
  clearTimers()
  token += 1
  abort?.abort()
  abort = null
  updateProgress.set(0)
  updatePhase.set('available')
}

export function installUpdate() {
  if (updatePhase() !== 'ready') return
  clearTimers()
  if (kind === 'package') {
    updatePhase.set('restarting')
    void restartToPackage().catch((error) => {
      updateError.set(messageOf(error))
      updatePhase.set('error')
    })
    return
  }
  updatePhase.set('installing')
  void (async () => {
    try {
      await installOnQuit()
      updatePhase.set('restarting')
      await installAndRestart()
    } catch (error) {
      updateError.set(messageOf(error))
      updatePhase.set('error')
    }
  })()
}

export function dismissUpdate() {
  clearTimers()
  token += 1
  abort?.abort()
  abort = null
  updateNotesOpen.set(false)
  if (updatePhase() === 'error') updateProgress.set(0)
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
