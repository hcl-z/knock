import process from 'node:process'
import { defineConfig } from 'vitepress'

const base = process.env.DOCS_BASE || '/'

export default defineConfig({
  base,
  lang: 'zh-CN',
  title: 'Knock 插件开发',
  description: 'Knock 启动器插件开发文档：命令行、配置、接口、组件与发布。',
  cleanUrls: true,
  head: [
    ['meta', { name: 'theme-color', content: '#3b82f6' }],
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${base}logo.svg` }],
  ],
  themeConfig: {
    logo: '/logo.svg',
    nav: [
      { text: '指南', link: '/guide/getting-started' },
      { text: '配置', link: '/config/plugin-json' },
      { text: '接口', link: '/api/' },
      { text: '组件', link: '/components/' },
      { text: '参考', link: '/resources/platforms' },
    ],
    sidebar: [
      {
        text: '指南',
        items: [
          { text: '总览', link: '/' },
          { text: '快速开始', link: '/guide/getting-started' },
          { text: '命令行工具', link: '/guide/cli' },
          { text: '本地开发与热更新', link: '/guide/dev' },
          { text: '从 Raycast 与 uTools 迁移', link: '/guide/migration' },
          { text: '构建与发布', link: '/guide/publish' },
        ],
      },
      {
        text: '配置',
        items: [
          { text: '插件清单', link: '/config/plugin-json' },
          { text: '命令', link: '/config/commands' },
          { text: '触发器', link: '/config/triggers' },
          { text: '参数与偏好', link: '/config/fields' },
          { text: '能力与权限', link: '/config/capabilities' },
        ],
      },
      {
        text: '接口',
        items: [
          { text: '接口总览', link: '/api/' },
          { text: '上下文', link: '/api/context' },
          { text: '结果与错误', link: '/api/results' },
          { text: '反馈与窗口', link: '/api/host' },
          { text: '系统与上下文', link: '/api/system' },
          { text: '屏幕与输入', link: '/api/screen' },
          { text: '剪贴板', link: '/api/clipboard' },
          { text: '事件', link: '/api/events' },
          { text: '存储', link: '/api/storage' },
        ],
      },
      {
        text: '组件',
        items: [
          { text: '组件与主题', link: '/components/' },
          { text: '布局与内容', link: '/components/layout' },
          { text: '表单控件', link: '/components/form' },
          { text: '内容与弹层', link: '/components/content' },
          { text: '静态资源', link: '/components/assets' },
          { text: '界面写法', link: '/components/patterns' },
        ],
      },
      {
        text: '参考',
        items: [
          { text: '平台差异', link: '/resources/platforms' },
          { text: '示例', link: '/resources/examples' },
        ],
      },
    ],
    search: { provider: 'local' },
    outline: { level: [2, 3], label: '本页目录' },
    docFooter: { prev: '上一页', next: '下一页' },
    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '菜单',
    darkModeSwitchLabel: '外观',
  },
})
