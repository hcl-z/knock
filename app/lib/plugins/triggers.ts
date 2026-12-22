import type { CommandRecord } from './command-index'
import type { ImageInput, PluginTrigger, TriggerFile, WindowInput } from './types'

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

function extensionsOf(list: string[] | undefined): string[] {
  return (list ?? []).map((item) => item.replace(/^\./, '').toLowerCase())
}

function matchesFile(trigger: Extract<PluginTrigger, { type: 'files' }>, file: TriggerFile): boolean {
  const directory = file.isDirectory === true
  if (trigger.fileType === 'directory' && !directory) return false
  if (trigger.fileType === 'file' && directory) return false
  if (trigger.extensions?.length) {
    if (directory) return false
    const extension = fileExtension(file.name)
    if (!extensionsOf(trigger.extensions).includes(extension)) return false
  }
  if (trigger.exclude?.length && !directory) {
    if (extensionsOf(trigger.exclude).includes(fileExtension(file.name))) return false
  }
  if (trigger.match) {
    const regex = regexOf(trigger.match)
    if (!regex || !regex.test(file.path ?? file.name)) return false
  }
  return true
}

function matchesCount(trigger: Extract<PluginTrigger, { type: 'files' }>, count: number): boolean {
  if (trigger.minLength !== undefined && count < trigger.minLength) return false
  if (trigger.maxLength !== undefined && count > trigger.maxLength) return false
  return true
}

export function matchFileTriggers(commands: CommandRecord[], files: TriggerFile[]): TriggerMatch[] {
  if (files.length === 0) return []
  return commands.flatMap((command) => {
    for (const trigger of command.triggers) {
      if (trigger.type !== 'files') continue
      if (!matchesCount(trigger, files.length)) continue
      if (!files.every((file) => matchesFile(trigger, file))) continue
      return [{ command, trigger }]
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

export function matchWindowTriggers(commands: CommandRecord[], window: WindowInput): TriggerMatch[] {
  const application = window.application.trim().toLowerCase()
  if (!application) return []
  return commands.flatMap((command) => {
    for (const trigger of command.triggers) {
      if (trigger.type !== 'window') continue
      const applications = trigger.match.applications.map((name) => name.trim().toLowerCase())
      if (!applications.includes(application)) continue
      if (trigger.match.title && window.title) {
        const regex = regexOf(trigger.match.title)
        if (!regex || !regex.test(window.title)) continue
      }
      return [{ command, trigger }]
    }
    return []
  })
}

export function textTriggerInput(text: string): string {
  return text
}

export function fileTriggerInput(files: TriggerFile[]): TriggerFile[] {
  return files.map((file) => ({
    path: file.path,
    name: file.name,
    type: file.type,
    ...(file.isDirectory ? { isDirectory: true } : {}),
  }))
}

export function imageTriggerInput(image: ImageInput): ImageInput {
  return image
}
