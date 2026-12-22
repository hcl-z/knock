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
} from './state'

const UPDATED_KEY = 'knock.updated'

let timers: ReturnType<typeof setTimeout>[] = []
let abort: AbortController | null = null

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

export async function checkForUpdates() {
  clearTimers()
  updateNotesOpen.set(false)
  const shell = shellInfo()
  const version = shell.version ?? ''
  updateCurrentVersion.set(version)
  if (!version) return
  const updated = await Storage.getItem(UPDATED_KEY).catch(() => null)
  if (updated !== null && updated === version) {
    await Storage.removeItem(UPDATED_KEY).catch(() => {})
    updateHasUpdate.set(false)
    updateDownloaded.set(false)
    updatePhase.set('done')
    later(() => {
      if (updatePhase() === 'done') updatePhase.set('idle')
    }, 6000)
    return
  }
  updatePhase.set('checking')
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

export function downloadUpdateNow() {
  const phase = updatePhase()
  if (phase !== 'available' && phase !== 'error') return
  const release = updateRelease()
  if (release && !release.canInstall) {
    if (release.url) void openUrl(release.url).catch(() => {})
    dismissUpdate()
    return
  }
  clearTimers()
  updateNotesOpen.set(false)
  updateProgress.set(0)
  updateError.set('')
  updatePhase.set('downloading')
  const controller = new AbortController()
  abort = controller
  downloadUpdate(
    ({ received, total }) => {
      if (!total) return
      updateProgress.set(Math.max(0, Math.min(100, (received / total) * 100)))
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
  updatePhase.set('available')
}

export function installUpdate() {
  if (updatePhase() !== 'ready') return
  clearTimers()
  updatePhase.set('installing')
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
