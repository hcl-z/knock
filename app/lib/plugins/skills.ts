import type { LoadedPlugin } from './loader'

export type SkillDescriptor = {
  id: string
  pluginId: string
  pluginTitle: string
  name: string
  title?: string
  entry: string
  version?: string
}

export type SkillDocument = {
  name: string
  title?: string
  description: string
  version?: string
  body: string
}

export type SkillRegistry = {
  skills: SkillDescriptor[]
  issues: string[]
}

export const SKILL_MAX_BYTES = 256 * 1024

export function buildSkillRegistry(plugins: LoadedPlugin[]): SkillRegistry {
  const skills: SkillDescriptor[] = []
  const issues: string[] = []
  for (const plugin of plugins) {
    const manifest = plugin.package.manifest
    const declared = manifest.skills ?? []
    if (declared.length === 0) continue
    if (manifest.capabilities.skills !== true) {
      issues.push(`${manifest.id}: 缺少 skills 能力`)
      continue
    }
    for (const skill of declared) {
      skills.push({
        id: `${manifest.id}:${skill.name}`,
        pluginId: manifest.id,
        pluginTitle: manifest.title,
        name: skill.name,
        title: skill.title,
        entry: skill.entry,
        version: skill.version,
      })
    }
  }
  return { skills, issues }
}

export function parseSkillDocument(text: string): { ok: true; document: SkillDocument } | { ok: false; error: string } {
  if (text.length > SKILL_MAX_BYTES) return { ok: false, error: 'Skill 文件过大' }
  const normalized = text.replace(/\r\n/g, '\n')
  if (!normalized.startsWith('---\n')) return { ok: false, error: 'Skill 缺少 front matter' }
  const end = normalized.indexOf('\n---', 4)
  if (end < 0) return { ok: false, error: 'Skill front matter 未结束' }
  const header = normalized.slice(4, end)
  const body = normalized.slice(end + 4).replace(/^\n+/, '').trim()
  const fields: Record<string, string> = {}
  for (const line of header.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const colon = trimmed.indexOf(':')
    if (colon <= 0) return { ok: false, error: `front matter 行不合法：${trimmed}` }
    const key = trimmed.slice(0, colon).trim()
    const value = trimmed.slice(colon + 1).trim().replace(/^["']|["']$/g, '')
    fields[key] = value
  }
  if (!fields.name) return { ok: false, error: 'Skill 缺少 name' }
  if (!fields.description) return { ok: false, error: 'Skill 缺少 description' }
  return {
    ok: true,
    document: {
      name: fields.name,
      title: fields.title,
      description: fields.description,
      version: fields.version,
      body,
    },
  }
}

export type LoadedSkill = SkillDescriptor & {
  document: SkillDocument
  effectiveVersion: string
}

export type SkillLoadOptions = {
  readText(plugin: LoadedPlugin, entry: string): Promise<string | null>
}

export async function loadSkills(
  plugins: LoadedPlugin[],
  options: SkillLoadOptions,
): Promise<{ skills: LoadedSkill[]; issues: string[] }> {
  const registry = buildSkillRegistry(plugins)
  const skills: LoadedSkill[] = []
  const issues = [...registry.issues]
  for (const skill of registry.skills) {
    const plugin = plugins.find((item) => item.package.manifest.id === skill.pluginId)
    if (!plugin) continue
    const text = await options.readText(plugin, skill.entry).catch(() => null)
    if (text === null) {
      issues.push(`${skill.id}: 读取失败`)
      continue
    }
    const parsed = parseSkillDocument(text)
    if (!parsed.ok) {
      issues.push(`${skill.id}: ${parsed.error}`)
      continue
    }
    skills.push({
      ...skill,
      document: parsed.document,
      effectiveVersion: skill.version ?? parsed.document.version ?? '0.0.0',
    })
  }
  return { skills, issues }
}
