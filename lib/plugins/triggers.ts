import type { CommandRecord } from './command-index'
import type { PluginTrigger, TriggerFile, TriggerPayload } from './types'

export type TriggerMatch = {
  command: CommandRecord
  trigger: PluginTrigger
}

function fileExtension(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? name
  const dot = base.lastIndexOf('.')
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : ''
}

function regexOf(pattern: string | undefined): RegExp | null {
  if (!pattern) return null
  try {
    return new RegExp(pattern)
  } catch {
    return null
  }
}

function matchesFile(trigger: Extract<PluginTrigger, { type: 'files' }>, file: TriggerFile): boolean {
  const directory = file.isDirectory === true
  if (trigger.fileType === 'directory' && !directory) return false
  if (trigger.fileType === 'file' && directory) return false
  if (trigger.extensions?.length) {
    if (directory) return false
    const extension = fileExtension(file.name)
    const allowed = trigger.extensions.map((item) => item.replace(/^\./, '').toLowerCase())
    if (!allowed.includes(extension)) return false
  }
  if (trigger.match) {
    const regex = regexOf(trigger.match)
    if (!regex || !regex.test(file.path ?? file.name)) return false
  }
  return true
}

export function matchFileTriggers(commands: CommandRecord[], files: TriggerFile[]): TriggerMatch[] {
  if (files.length === 0) return []
  return commands.flatMap((command) => {
    for (const trigger of command.triggers) {
      if (trigger.type === 'files' && files.every((file) => matchesFile(trigger, file))) {
        return [{ command, trigger }]
      }
    }
    return []
  })
}

export function matchTextTriggers(commands: CommandRecord[], text: string): TriggerMatch[] {
  if (!text) return []
  return commands.flatMap((command) => {
    for (const trigger of command.triggers) {
      if (trigger.type !== 'text') continue
      const match = trigger.match
      if (match?.minLength !== undefined && text.length < match.minLength) continue
      if (match?.maxLength !== undefined && text.length > match.maxLength) continue
      if (match?.pattern) {
        const regex = regexOf(match.pattern)
        if (!regex || !regex.test(text)) continue
      }
      return [{ command, trigger }]
    }
    return []
  })
}

export function matchImageTriggers(commands: CommandRecord[]): TriggerMatch[] {
  return commands.flatMap((command) => {
    const trigger = command.triggers.find((item) => item.type === 'image')
    return trigger ? [{ command, trigger }] : []
  })
}

export function textTriggerPayload(text: string): TriggerPayload {
  return { type: 'text', text }
}

export function fileTriggerPayload(files: TriggerFile[]): TriggerPayload {
  return {
    type: 'files',
    files: files.map((file) => ({
      path: file.path,
      name: file.name,
      type: file.type,
      ...(file.isDirectory ? { isDirectory: true } : {}),
    })),
  }
}

export function imageTriggerPayload(image: { url?: string; path?: string; type?: string }): TriggerPayload {
  return { type: 'image', image }
}
