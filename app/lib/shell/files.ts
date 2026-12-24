import { signal } from 'nsh'
import {
  filesRefresh as nativeRefresh,
  filesStart as nativeStart,
  filesStatus as nativeStatus,
  searchFiles,
  type FileHit,
  type FilesStatus,
} from '../files'
import { dataRoot, query, showToast } from './state'

export const fileHits = signal<FileHit[]>([])
export const fileHitsQuery = signal('')
export const filesStatus = signal<FilesStatus | null>(null)
let started = false
let statusTimer: ReturnType<typeof setInterval> | null = null

const SEARCH_LIMIT = 50
const SEARCH_DEBOUNCE_MS = 80
let searchTimer: ReturnType<typeof setTimeout> | null = null
let pendingQuery: string | null = null

function cancelPendingSearch() {
  if (searchTimer !== null) {
    clearTimeout(searchTimer)
    searchTimer = null
  }
  pendingQuery = null
}

function isBusy(status: FilesStatus | null): boolean {
  return status !== null && (status.state === 'indexing' || status.refreshing)
}

function stopPolling() {
  if (statusTimer !== null) {
    clearInterval(statusTimer)
    statusTimer = null
  }
}

function watchStatus() {
  if (!isBusy(filesStatus()) || statusTimer !== null) return
  statusTimer = setInterval(() => {
    const next = nativeStatus()
    if (!next) return
    filesStatus.set(next)
    if (!isBusy(next)) {
      stopPolling()
      syncFileHits(query(), { immediate: true })
    }
  }, 400)
}

function applyStatus(status: FilesStatus | null) {
  if (!status) return
  filesStatus.set(status)
  if (isBusy(status)) watchStatus()
  else stopPolling()
}

export function initFiles() {
  if (started) return
  started = true
  applyStatus(nativeStart(dataRoot))
}

export function refreshFilesIndex() {
  applyStatus(nativeRefresh())
  showToast('正在重建文件索引')
}

function runFileSearch(trimmed: string) {
  const status = filesStatus()
  if (status && status.entries === 0 && status.state === 'indexing') {
    if (fileHits().length > 0) fileHits.set([])
    fileHitsQuery.set(trimmed)
    return
  }
  fileHits.set(searchFiles(trimmed, SEARCH_LIMIT))
  fileHitsQuery.set(trimmed)
}

export function syncFileHits(text: string, options?: { immediate?: boolean }) {
  const trimmed = text.trim()
  if (!trimmed) {
    cancelPendingSearch()
    if (fileHits().length > 0) fileHits.set([])
    if (fileHitsQuery() !== '') fileHitsQuery.set('')
    return
  }
  if (options?.immediate) {
    cancelPendingSearch()
    runFileSearch(trimmed)
    return
  }
  if (trimmed === fileHitsQuery() && pendingQuery === null) return
  cancelPendingSearch()
  pendingQuery = trimmed
  searchTimer = setTimeout(() => {
    searchTimer = null
    if (pendingQuery !== trimmed) return
    pendingQuery = null
    runFileSearch(trimmed)
  }, SEARCH_DEBOUNCE_MS)
}
