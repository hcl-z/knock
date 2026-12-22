import type { PluginCapabilities, PluginManifest } from './types'

export type CapabilityRisk = 'low' | 'medium' | 'high'

export type CapabilityMeta = {
  name: keyof PluginCapabilities
  label: string
  description: string
  risk: CapabilityRisk
  confirmAtInstall: boolean
  confirmOnFirstUse: boolean
  allowBackground: boolean
  requiresNativeConsent: boolean
}

export const CAPABILITY_META: Record<keyof PluginCapabilities, CapabilityMeta> = {
  clipboard: {
    name: 'clipboard',
    label: '剪贴板',
    description: '读取和写入文本或图片',
    risk: 'low',
    confirmAtInstall: false,
    confirmOnFirstUse: true,
    allowBackground: false,
    requiresNativeConsent: false,
  },
  clipboardWatch: {
    name: 'clipboardWatch',
    label: '剪贴板监控',
    description: '在后台持续读取剪贴板并保存历史',
    risk: 'medium',
    confirmAtInstall: true,
    confirmOnFirstUse: false,
    allowBackground: true,
    requiresNativeConsent: false,
  },
  picker: {
    name: 'picker',
    label: '文件选择器',
    description: '让用户选择文件、图片或目录',
    risk: 'low',
    confirmAtInstall: false,
    confirmOnFirstUse: true,
    allowBackground: false,
    requiresNativeConsent: false,
  },
  storage: {
    name: 'storage',
    label: '插件存储',
    description: '保存插件自己的配置和状态',
    risk: 'low',
    confirmAtInstall: false,
    confirmOnFirstUse: false,
    allowBackground: true,
    requiresNativeConsent: false,
  },
  secureStorage: {
    name: 'secureStorage',
    label: '安全存储',
    description: '保存 API Key、令牌和 OAuth 凭据',
    risk: 'medium',
    confirmAtInstall: true,
    confirmOnFirstUse: false,
    allowBackground: true,
    requiresNativeConsent: false,
  },
  notifications: {
    name: 'notifications',
    label: '系统通知',
    description: '发送系统通知、Toast 和 HUD',
    risk: 'low',
    confirmAtInstall: false,
    confirmOnFirstUse: true,
    allowBackground: true,
    requiresNativeConsent: true,
  },
  openUrl: {
    name: 'openUrl',
    label: '打开链接',
    description: '用默认程序打开 URL',
    risk: 'low',
    confirmAtInstall: false,
    confirmOnFirstUse: true,
    allowBackground: false,
    requiresNativeConsent: false,
  },
  network: {
    name: 'network',
    label: '网络访问',
    description: '访问声明的网络主机',
    risk: 'medium',
    confirmAtInstall: true,
    confirmOnFirstUse: false,
    allowBackground: true,
    requiresNativeConsent: false,
  },
  fs: {
    name: 'fs',
    label: '文件访问',
    description: '读写声明的目录',
    risk: 'medium',
    confirmAtInstall: true,
    confirmOnFirstUse: false,
    allowBackground: true,
    requiresNativeConsent: false,
  },
  host: {
    name: 'host',
    label: '系统调用',
    description: '通过固定 Host RPC 打开路径或显示文件',
    risk: 'medium',
    confirmAtInstall: true,
    confirmOnFirstUse: true,
    allowBackground: false,
    requiresNativeConsent: false,
  },
  windows: {
    name: 'windows',
    label: '窗口',
    description: '创建插件窗口',
    risk: 'low',
    confirmAtInstall: false,
    confirmOnFirstUse: false,
    allowBackground: false,
    requiresNativeConsent: false,
  },
  webview: {
    name: 'webview',
    label: '内嵌浏览器',
    description: '在插件视图里显示网页',
    risk: 'medium',
    confirmAtInstall: true,
    confirmOnFirstUse: false,
    allowBackground: false,
    requiresNativeConsent: false,
  },
  selection: {
    name: 'selection',
    label: '选中文本与前台窗口',
    description: '读取选中文本、访达选中项、前台应用与窗口标题',
    risk: 'medium',
    confirmAtInstall: true,
    confirmOnFirstUse: true,
    allowBackground: false,
    requiresNativeConsent: true,
  },
  apps: {
    name: 'apps',
    label: '应用列表',
    description: '读取已安装应用列表与图标',
    risk: 'low',
    confirmAtInstall: false,
    confirmOnFirstUse: true,
    allowBackground: false,
    requiresNativeConsent: false,
  },
  process: {
    name: 'process',
    label: '子进程',
    description: '按白名单运行可执行文件',
    risk: 'high',
    confirmAtInstall: true,
    confirmOnFirstUse: true,
    allowBackground: false,
    requiresNativeConsent: false,
  },
  screen: {
    name: 'screen',
    label: '屏幕与输入',
    description: '读取屏幕信息、截图、取色和模拟键鼠输入',
    risk: 'high',
    confirmAtInstall: true,
    confirmOnFirstUse: true,
    allowBackground: false,
    requiresNativeConsent: true,
  },
  schedule: {
    name: 'schedule',
    label: '后台调度',
    description: '按间隔运行后台命令',
    risk: 'medium',
    confirmAtInstall: true,
    confirmOnFirstUse: false,
    allowBackground: true,
    requiresNativeConsent: false,
  },
  tools: {
    name: 'tools',
    label: 'AI 工具',
    description: '向 AI Agent 暴露工具',
    risk: 'medium',
    confirmAtInstall: true,
    confirmOnFirstUse: false,
    allowBackground: false,
    requiresNativeConsent: false,
  },
  resources: {
    name: 'resources',
    label: '资源提供',
    description: '通过 plugin:// URI 提供只读资源',
    risk: 'low',
    confirmAtInstall: false,
    confirmOnFirstUse: false,
    allowBackground: true,
    requiresNativeConsent: false,
  },
  mcp: {
    name: 'mcp',
    label: 'MCP 服务器',
    description: '声明并连接 MCP 服务器',
    risk: 'high',
    confirmAtInstall: true,
    confirmOnFirstUse: true,
    allowBackground: false,
    requiresNativeConsent: false,
  },
  skills: {
    name: 'skills',
    label: 'Agent Skills',
    description: '向 AI Agent 提供 Skill 文件',
    risk: 'medium',
    confirmAtInstall: true,
    confirmOnFirstUse: false,
    allowBackground: true,
    requiresNativeConsent: false,
  },
}

export function normalizeCapabilities(value: PluginCapabilities): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(value) as (keyof PluginCapabilities)[]) {
    const item = value[key]
    if (item === undefined || item === null) continue
    if (typeof item === 'boolean') {
      if (!item) continue
      out[key] = true
      continue
    }
    out[key] = item
  }
  return out
}

export function capabilitySummary(value: PluginCapabilities): {
  capabilities: CapabilityMeta[]
  highestRisk: CapabilityRisk
} {
  const capabilities: CapabilityMeta[] = []
  for (const key of Object.keys(value) as (keyof PluginCapabilities)[]) {
    const item = value[key]
    if (item === undefined || item === null || item === false) continue
    if (Array.isArray(item) && item.length === 0) continue
    const meta = CAPABILITY_META[key]
    if (!meta) continue
    if (key === 'screen' && typeof item === 'object') {
      const screen = item as NonNullable<PluginCapabilities['screen']>
      const parts: string[] = []
      if (screen.capture) parts.push('屏幕截图')
      if (screen.colorPick) parts.push('屏幕取色')
      if (screen.input) parts.push('模拟键鼠输入')
      if (parts.length === 0) parts.push('显示器与光标信息')
      const risk: CapabilityRisk = screen.input ? 'high' : screen.capture || screen.colorPick ? 'medium' : 'low'
      capabilities.push({
        ...meta,
        description: parts.join('、'),
        risk,
        confirmAtInstall: screen.capture === true || screen.colorPick === true || screen.input === true,
        requiresNativeConsent: screen.capture === true || screen.colorPick === true || screen.input === true,
      })
      continue
    }
    capabilities.push(meta)
  }
  const rank: Record<CapabilityRisk, number> = { low: 0, medium: 1, high: 2 }
  const highestRisk = capabilities.reduce<CapabilityRisk>(
    (current, item) => (rank[item.risk] > rank[current] ? item.risk : current),
    'low',
  )
  return { capabilities, highestRisk }
}

export function capabilityAllowsBackground(type: keyof PluginCapabilities): boolean {
  return CAPABILITY_META[type].allowBackground
}

export function permissionsForManifest(manifest: Pick<PluginManifest, 'capabilities' | 'commands'>): {
  capabilities: CapabilityMeta[]
  highestRisk: CapabilityRisk
  summary: string[]
  disabledForBackground: string[]
} {
  const result = capabilitySummary(manifest.capabilities)
  const hasBackground = manifest.commands.some((command) => command.mode === 'no-view' || command.mode === 'menu-bar' || command.mode === 'service')
  const disabledForBackground: string[] = []
  if (hasBackground) {
    for (const item of result.capabilities) {
      if (!item.allowBackground) disabledForBackground.push(item.name)
    }
  }
  return {
    ...result,
    summary: result.capabilities.map((item) => `${item.label}（${item.risk}）：${item.description}`),
    disabledForBackground,
  }
}
