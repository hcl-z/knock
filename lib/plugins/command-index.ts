import { foldText, matchEntries, type MatchEntry } from './match'
import type { PluginCommand, PluginRecord, PluginTrigger } from './types'
import { usageBoost, type UsageStore } from './usage'

export type CommandRecord = {
  id: string
  pluginId: string
  pluginName: string
  title: string
  subtitle?: string
  description?: string
  icon: string
  mode: PluginCommand['mode']
  entry: string
  keywords: string[]
  triggers: PluginTrigger[]
  command: PluginCommand
}

export type MatchSource = 'title' | 'keyword' | 'subtitle' | 'trigger' | 'description' | 'pinyin'

export type CommandMatch = CommandRecord & {
  score: number
  matchedBy: MatchSource
}

export type MatchOptions = {
  usage?: UsageStore
  now?: number
  pinyin?: boolean
}

export type PluginSearchRecord = {
  id: string
  title: string
  description?: string
  keywords?: string[]
}

export type PluginMatch = {
  pluginId: string
  score: number
  matchedBy: 'title' | 'keyword' | 'description' | 'pinyin'
}

export function buildCommandIndex(plugins: PluginRecord[]): CommandRecord[] {
  return plugins.flatMap((plugin) =>
    plugin.commands.filter((command) => command.mode !== 'service').map((command) => ({
      id: `${plugin.id}:${command.name}`,
      pluginId: plugin.id,
      pluginName: plugin.name,
      title: command.title,
      subtitle: command.subtitle,
      description: command.description,
      icon: command.icon ?? plugin.icon,
      mode: command.mode,
      entry: command.entry,
      keywords: command.keywords ?? [],
      triggers: command.triggers ?? [],
      command,
    })),
  )
}

function keywordsOf(command: CommandRecord): string[] {
  const triggerKeywords = command.triggers
    .filter((trigger): trigger is Extract<PluginTrigger, { type: 'keyword' }> => trigger.type === 'keyword')
    .map((trigger) => trigger.value)
  return [...command.keywords, ...triggerKeywords]
}

function commandEntry(command: CommandRecord): MatchEntry {
  return {
    key: command.id,
    kind: 'command',
    title: command.title,
    subtitle: command.subtitle,
    description: command.description,
    keywords: keywordsOf(command),
  }
}

export function matchCommands(commands: CommandRecord[], query: string, options: MatchOptions = {}): CommandMatch[] {
  const usage = options.usage ?? {}
  const now = options.now ?? Date.now()
  if (!foldText(query)) {
    const indexed = commands.map((command, index) => ({ command, index }))
    indexed.sort((a, b) => {
      const ua = usage[a.command.id]
      const ub = usage[b.command.id]
      const lastA = ua?.lastUsedAt ?? 0
      const lastB = ub?.lastUsedAt ?? 0
      if (lastA !== lastB) return lastB - lastA
      const countA = ua?.count ?? 0
      const countB = ub?.count ?? 0
      if (countA !== countB) return countB - countA
      return a.index - b.index
    })
    return indexed.map(({ command }, index) => ({
      ...command,
      score: 1000 - index + usageBoost(usage[command.id], now),
      matchedBy: 'title' as const,
    }))
  }
  const byKey = new Map(commands.map((command) => [command.id, command]))
  return matchEntries(commands.map(commandEntry), query, { pinyin: options.pinyin !== false })
    .flatMap((hit) => {
      const command = byKey.get(hit.key)
      if (!command) return []
      return [
        {
          ...command,
          score: hit.score + usageBoost(usage[hit.key], now),
          matchedBy: hit.matchedBy as MatchSource,
        },
      ]
    })
    .sort((a, b) => b.score - a.score)
}

export function matchPlugins(plugins: PluginSearchRecord[], query: string, options: { pinyin?: boolean } = {}): PluginMatch[] {
  if (!foldText(query)) return []
  const byId = new Map(plugins.map((plugin) => [plugin.id, plugin]))
  return matchEntries(
    plugins.map((plugin) => ({
      key: plugin.id,
      kind: 'plugin' as const,
      title: plugin.title,
      description: plugin.description,
      keywords: plugin.keywords ?? [],
    })),
    query,
    { pinyin: options.pinyin !== false },
  ).flatMap((hit) => {
    const plugin = byId.get(hit.key)
    if (!plugin) return []
    return [{ pluginId: plugin.id, score: hit.score, matchedBy: hit.matchedBy as PluginMatch['matchedBy'] }]
  })
}

export function commandsForTrigger(commands: CommandRecord[], trigger: PluginTrigger['type']): CommandRecord[] {
  return commands.filter((command) => command.triggers.some((item) => item.type === trigger))
}
