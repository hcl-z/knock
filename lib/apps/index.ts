import { nativeModule } from 'nsh'
import { openPath } from 'nsh/desktop'
import process from 'process'
import { pinyinOf } from '../plugins/pinyin'

export type AppEntry = {
  id?: string
  name: string
  path: string
  icon: string | null
  launch?: string[][]
}

type NativeApps = { list(dataDir: string): string }

let nativeApps: NativeApps | null = null
try {
  nativeApps = nativeModule<{ Apps: NativeApps }>('plugins-native').Apps
} catch {}

export async function launchApp(app: AppEntry): Promise<void> {
  if (app.launch) {
    for (const [command, ...args] of app.launch) {
      try {
        process.spawn(command, args)
        return
      } catch {}
    }
  }
  await openPath(app.path)
}

const sortKey = (name: string) => pinyinOf(name).full || name.toLowerCase()

function parseEntry(value: unknown): AppEntry | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  if (typeof record.name !== 'string' || typeof record.path !== 'string') return null
  const id = typeof record.id === 'string' && record.id ? record.id : undefined
  const icon = typeof record.icon === 'string' ? record.icon : null
  const launch = Array.isArray(record.launch)
    ? record.launch.filter(
        (command): command is string[] => Array.isArray(command) && command.every((part) => typeof part === 'string'),
      )
    : undefined
  return { id, name: record.name, path: record.path, icon, launch }
}

export type LoadAppsOptions = {
  dataDir: string | null
  onUpdate: (apps: AppEntry[]) => void
}

export async function loadInstalledApps(options: LoadAppsOptions): Promise<number> {
  let entries: AppEntry[] = []
  if (nativeApps) {
    try {
      const parsed = JSON.parse(nativeApps.list(options.dataDir ?? ''))
      if (Array.isArray(parsed)) entries = parsed.map(parseEntry).filter((entry): entry is AppEntry => entry !== null)
    } catch {}
  }
  entries.sort((a, b) => sortKey(a.name).localeCompare(sortKey(b.name)))
  options.onUpdate(entries)
  return entries.length
}
