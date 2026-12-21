import { normalizeText, pinyinScore, subsequenceScore } from './pinyin'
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

export type MatchSource = 'title' | 'keyword' | 'trigger' | 'description' | 'pinyin'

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

function normalize(value: string): string {
  return normalizeText(value)
}

export function buildCommandIndex(plugins: PluginRecord[]): CommandRecord[] {
  return plugins.flatMap((plugin) =>
    plugin.commands.map((command) => ({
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

type Candidate = { text: string; matchedBy: MatchSource; weight: number }

function candidatesOf(command: CommandRecord): Candidate[] {
  return [
    { text: command.title, matchedBy: 'title', weight: 100 },
    ...command.keywords.map((keyword) => ({ text: keyword, matchedBy: 'keyword' as const, weight: 80 })),
    ...(command.description ? [{ text: command.description, matchedBy: 'description' as const, weight: 30 }] : []),
    ...command.triggers
      .filter((trigger): trigger is Extract<PluginTrigger, { type: 'keyword' }> => trigger.type === 'keyword')
      .map((trigger) => ({ text: trigger.value, matchedBy: 'trigger' as const, weight: 70 })),
  ]
}

function pinyinCandidatesOf(command: CommandRecord): Candidate[] {
  return [
    { text: command.title, matchedBy: 'pinyin', weight: 85 },
    ...command.keywords.map((keyword) => ({ text: keyword, matchedBy: 'pinyin' as const, weight: 65 })),
    ...command.triggers
      .filter((trigger): trigger is Extract<PluginTrigger, { type: 'keyword' }> => trigger.type === 'keyword')
      .map((trigger) => ({ text: trigger.value, matchedBy: 'pinyin' as const, weight: 55 })),
  ]
}

export function matchCommands(commands: CommandRecord[], query: string, options: MatchOptions = {}): CommandMatch[] {
  const normalizedQuery = normalize(query)
  const usage = options.usage ?? {}
  const now = options.now ?? Date.now()
  if (!normalizedQuery) {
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
      matchedBy: 'title',
    }))
  }
  const usePinyin = options.pinyin !== false
  return commands
    .flatMap((command) => {
      const direct = candidatesOf(command)
        .map((candidate) => ({ ...candidate, score: subsequenceScore(normalizedQuery, normalize(candidate.text)) }))
        .filter((candidate) => candidate.score !== null)
        .map((candidate) => ({ ...command, score: candidate.weight + (candidate.score as number), matchedBy: candidate.matchedBy }))
      const pinyin = usePinyin
        ? pinyinCandidatesOf(command)
            .map((candidate) => ({ ...candidate, score: pinyinScore(normalizedQuery, candidate.text) }))
            .filter((candidate) => candidate.score !== null)
            .map((candidate) => ({ ...command, score: candidate.weight + (candidate.score as number), matchedBy: candidate.matchedBy }))
        : []
      return [...direct, ...pinyin]
    })
    .map((match) => ({ ...match, score: match.score + usageBoost(usage[match.id], now) }))
    .sort((a, b) => b.score - a.score)
    .filter((match, index, all) => all.findIndex((item) => item.id === match.id) === index)
}

export function matchPlugins(plugins: PluginSearchRecord[], query: string, options: { pinyin?: boolean } = {}): PluginMatch[] {
  const normalizedQuery = normalize(query)
  if (!normalizedQuery) return []
  const usePinyin = options.pinyin !== false
  return plugins
    .flatMap((plugin) => {
      const candidates: { text: string; matchedBy: PluginMatch['matchedBy']; weight: number }[] = [
        { text: plugin.title, matchedBy: 'title', weight: 100 },
        ...(plugin.keywords ?? []).map((keyword) => ({ text: keyword, matchedBy: 'keyword' as const, weight: 80 })),
        ...(plugin.description ? [{ text: plugin.description, matchedBy: 'description' as const, weight: 30 }] : []),
      ]
      const direct = candidates
        .map((candidate) => ({ ...candidate, score: subsequenceScore(normalizedQuery, normalize(candidate.text)) }))
        .filter((candidate) => candidate.score !== null)
        .map((candidate) => ({ pluginId: plugin.id, score: candidate.weight + (candidate.score as number), matchedBy: candidate.matchedBy }))
      const pinyin = usePinyin
        ? candidates
            .map((candidate) => ({ ...candidate, score: pinyinScore(normalizedQuery, candidate.text) }))
            .filter((candidate) => candidate.score !== null)
            .map((candidate) => ({ pluginId: plugin.id, score: candidate.weight - 15 + (candidate.score as number), matchedBy: 'pinyin' as const }))
        : []
      return [...direct, ...pinyin]
    })
    .sort((a, b) => b.score - a.score)
    .filter((match, index, all) => all.findIndex((item) => item.pluginId === match.pluginId) === index)
}

export function commandsForTrigger(commands: CommandRecord[], trigger: PluginTrigger['type']): CommandRecord[] {
  return commands.filter((command) => command.triggers.some((item) => item.type === trigger))
}
