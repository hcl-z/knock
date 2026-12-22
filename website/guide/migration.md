# 从 Raycast 与 uTools 迁移

Knock 的插件在模型上对应 Raycast 的「清单 + TSX 组件库 + API」和 uTools 的「清单 + 触发 + 宿主 API」，但运行在 Knock 沙箱里，没有 Node.js。这一页给出常用 API 的对照表，方便把已有插件改写成 Knock 插件。

## 先理解差异

| | Raycast | uTools | Knock |
| --- | --- | --- | --- |
| 界面 | React 组件（List/Detail/Form/Grid） | 网页（HTML/Vue/React）+ preload | TSX + Knock 组件（经 `knock-sdk/ui` 分发） |
| 运行时 | Node（可读写文件、网络） | Electron + Node | QuickJS 沙箱 + 按能力授权 |
| 系统能力 | 进程内 API | `window.utools` | 宿主 API + capability |
| 清单 | `package.json` | `plugin.json` + `features` | `plugin.json` + `commands`（`keywords` 与 `trigger`） |
| 存储 | LocalStorage / Cache / 自己的文件 | dbStorage / db / localStorage | `storage` / `PluginCache` / `PluginDatabase` |
| 分发 | Raycast Store | uTools 插件市场 | `knock-plugins` 仓库 + 市场索引 |

## 清单字段对照

### Raycast → Knock

| Raycast | Knock | 说明 |
| --- | --- | --- |
| `name` / `title` / `description` / `icon` / `author` | `name` / `title` / `description` / `icon` / `author` | Knock 还要求 `schema: 1`、`id`、`version`、`build`、`categories`、`runtime.nsh` |
| `commands[].mode`: `view` / `no-view` / `menu-bar` | `commands[].mode` | 另支持 `service`（常驻）和 `widgets` |
| `commands[].name`（映射 `src/<name>.tsx`） | `commands[].name` + `entry` | 入口路径显式写在 `entry` |
| `commands[].keywords` / `subtitle` / `description` / `disabledByDefault` | 同名字段 | |
| `commands[].interval` | `commands[].schedule.interval` + `concurrency` | 仅 no-view / menu-bar |
| `commands[].arguments`（最多 3 个） | `commands[].arguments` | 类型见下 |
| `preferences` / `commands[].preferences` | 同名字段 | 命令级覆盖插件级 |
| 偏好类型 `textfield` | `text` | |
| 偏好类型 `password` / `checkbox` / `dropdown` / `file` / `directory` / `appPicker` | 同名 | Knock 的 `password` 存入安全存储 |
| `platforms` | `commands[].platforms` | 值改为小写：`macos` / `windows` / `linux` |
| `tools` | `tools` | 工具名对应同名 no-view 命令；`inputSchema` 顶层为 object |
| `ai.mcp` / `skills` | `mcp` / `skills` | 各自需要对应 capability |
| `widgets` | `widgets` | Knock 用任意 TSX 入口，不限于固定模板 |
| `deeplinks` | `knock://run/<插件 id>/<命令>?arguments=<URL 编码的 JSON>` | 启动器注册 `knock` scheme；参数校验失败或找不到命令时 toast 提示 |
| `owner` / `access` / `contributors` / `external` | 无 | 不需要 |

### uTools → Knock

| uTools | Knock |
| --- | --- |
| `features[].code` / `cmds[]` | 命令的 `keywords`（只用于搜索） |
| `features[].description` / `icon` / `platform` | `description` / `icon` / `commands[].platforms` |
| `cmds` 中的 `regex`（`match`、`minLength`、`maxLength`） | 命令的 `trigger: { type: 'text', match: { pattern, minLength, maxLength } }` |
| `cmds` 中的 `over` | 命令的 `trigger: { type: 'text' }`（不带 pattern 即任意文本） |
| `img` | 命令的 `trigger: { type: 'image' }` |
| `files`（`fileType`、`extensions`、`match`、数量） | 命令的 `trigger: { type: 'files', fileType, extensions, match, minLength, maxLength }` |
| `window`（`match.app`、`match.title`） | 命令的 `trigger: { type: 'window', match: { applications, title } }` |
| `mainPush` / `mainHide` | 暂不支持 |
| `pluginSetting` | `preferences`（由宿主设置页渲染） |
| `development.main` | 本地开发用 `knock dev` 热更新，发布用 `knock build` 打包 |
| `preload.js` 的 Node 能力 | 用内置模块与宿主 API 重写（见下表） |
| `tools` + `registerTool()` | manifest `tools` + 同名 no-view 命令 |

## API 对照

### 界面

Knock 没有高层 UI 套件：界面用 `knock-sdk/ui` 的组件重写，写法见 [组件与主题](/components/)。

| Raycast / uTools | Knock（`knock-sdk/ui`） | 备注 |
| --- | --- | --- |
| `List`、`List.Item`、`List.Section`、`List.EmptyView` | `List` + `View` / `Text` | 虚拟化列表；行内容与空状态自己画 |
| `List.Dropdown`、`Grid.Dropdown` | `Select` 或按钮组 | 放在搜索栏右侧 |
| `Detail`、`Detail.Metadata` | `Scroll` + `Markdown` | 元信息用 `View` / `Text` 排 |
| `Form.*` 字段、`Action.SubmitForm` | `Input`、`Checkbox`、`Select`、`Switch`、`DatePicker`、`Button` | 校验与提交自己写 |
| `Grid`、`Grid.Item` | `View` 布局 + `Scroll` / `List` | |
| `ActionPanel`、`Action`、`Action.CopyToClipboard` 等 | `keymap.bind`（`knock-sdk`）绑快捷键 + 底部提示条；动作里调宿主 API（`copyText`、`paste`、`openUrl`、`showInFinder`…） | 宿主 `⌘K` 操作面板提供命令级动作 |
| `useNavigation`、`Action.Push` | `signal` 保存当前页面/选中项，渲染对应内容 + 自己画返回按钮 | `Esc` 关闭命令视图 |
| `MenuBarExtra` | menu-bar 命令返回 `{ title, icon, menu }` | 点击通过 `onEvent('menu')` 或 `menuAction` 处理 |
| `Toast`、`showToast` | `showToast`（宿主 API）或自己画浮层 | |
| `showHUD` | `showHUD` | 无悬浮窗时降级为通知 |
| `confirmAlert` | `confirm` | 系统确认框（`AlertDialog`） |
| `Keyboard.Shortcut` | `keymap.bind('mod+enter', handler, { when: 'always' })` | |
| `Icon` / `Color` / `Image` | `Image` + 自带 SVG/PNG 资源（静态 import，见 [静态资源 assets](/components/assets)）+ `theme` token 与 `style`；暂不提供内置图标集 | |
| uTools `setSubInput` / `setSubInputValue` | `Input` + `signal` | 插件自己管理搜索框 |
| uTools `setExpandHeight` / 分离窗口 | 无 | 插件视图占满启动器窗口 |
| uTools `createBrowserWindow` / `ubrowser` | `WebView`（`knock-sdk/ui` 再导出，需 `webview` 能力） | `evaluate` / `sendInput` 支持情况因平台而异 |

### 宿主与系统

| Raycast / uTools | Knock SDK | 说明 |
| --- | --- | --- |
| `Clipboard.copy` / `read` / `readText` | `copyText`、`copyImage`、`readText`、`readImage` | 需要 `clipboard` 能力 |
| `Clipboard.paste` | `paste(content?)` | 关闭 + 还焦点 + 合成粘贴（macOS） |
| `Clipboard.copy({ file })` / `copyFile` | `copyFiles(paths)` | macOS 首期 |
| `Clipboard.read({ offset })` | 无 | 需要历史自己监听保存 |
| `getCopiedFiles` | `readFiles()` | 需要 `clipboard` 能力 |
| `hideMainWindowPasteText` / `hideMainWindowPasteFile` | `paste(text)` / `paste({ files })` | |
| `open`、`openInBrowser`、`shellOpenExternal` | `open`、`openUrl` | 需要 `openUrl` 能力 |
| `showInFinder`、`shellShowItemInFolder` | `showInFinder(path)` | 需要 `host: ["reveal"]` |
| `shellOpenPath` | `openPath(path)` | 需要 `fs.read` |
| `trash`、`shellTrashItem` | `trash(paths)` | 需要 `fs.write` |
| `showOpenDialog`、`Form.FilePicker` | `pickFiles`、`pickFolder`、`pickImages` | 需要 `picker` 能力 |
| `showSaveDialog` | `pickSavePath` | 需要 `picker` 能力 |
| `showNotification` | `showNotification` | 需要 `notifications` 能力 |
| `getSelectedText` | `getSelectedText()` | 需要 `selection` 能力（macOS） |
| `getSelectedFinderItems` | `getSelectedFinderItems()` | 需要 `selection` 能力（macOS） |
| `getFrontmostApplication` | `getFrontmostApplication()` | 需要 `selection` 能力 |
| `getApplications` / `getFileIcon` | `getApplications()`、`apps.icon` | 需要 `apps` 能力 |
| uTools `getPrimaryDisplay` / `getAllDisplays` / `getDisplayMatching` | `getPrimaryDisplay()`、`getAllDisplays()` | 需要 `screen` 能力；macOS |
| uTools `screenCapture` / `captureDisplay` | `screenCapture()`、`captureDisplay()` | 需要 `screen.capture`；返回 PNG data URL；macOS 需屏幕录制授权 |
| uTools `screenColorPick` | `screenColorPick()` | 需要 `screen.colorPick`；返回 `#rrggbb` 或 `null` |
| uTools `getCursorScreenPoint` | `getCursorScreenPoint()` | 需要 `screen` 能力 |
| uTools `simulateKeyboardTap` / `simulateMouse*` | `simulateKeyboardTap()`、`simulateMouseMove` / `Click` / `DoubleClick` / `RightClick` / `Drag` | 需要 `screen.input`；macOS 需辅助功能授权 |
| `getPath` / `getPluginLocalDataPath` / `getPluginTempPath` | `paths.dataDir`、`paths.cacheDir`、`paths.homeDir` 等 | |
| `environment` | `environment` | |
| `getPreferenceValues` / `onPluginEnter` 的 `action` | `commandContext()`、`getPreferenceValues()`、`getArguments()` | |
| `launchCommand` / `redirect` | `launchCommand({ pluginId?, command, arguments?, context? })` | |
| `openExtensionPreferences` | `openPluginSettings()` | |
| `updateCommandMetadata` | `updateCommandMetadata({ subtitle })` | |
| `popToRoot` / `closeMainWindow` / `hideMainWindow` / `outPlugin` | `closeView()` / `closeLauncher()` | |
| `onPluginReady` / `onPluginEnter` / `onPluginOut` | `onEvent('ready' / 'enter' / 'hide')` | |
| `requestSchedule` / `onScheduleTrigger` | manifest `schedule` + `onEvent('schedule')` | |
| `getFeatures` / `setFeature` / `removeFeature` | 不支持动态增删命令 | 可用 `updateCommandMetadata` 更新副标题 |
| `isMacOS` / `isWindows` / `isLinux` / `isDarkColors` / `getAppVersion` | `environment.platform`、`environment.appearance`、`environment.version` | |
| `getUser` | 无 | 没有账号体系 |

### 存储与网络

| Raycast / uTools | Knock SDK | 说明 |
| --- | --- | --- |
| `LocalStorage` / `dbStorage` | `storage` | 约 5MB，值可以是 JSON |
| `Cache` | `PluginCache` | 磁盘 LRU + TTL |
| uTools `db` / `dbDoc` / 附件 | `PluginDatabase` | 文档 `_id` / `_rev`，附件为文件 |
| `environment.supportPath` / `getPath` | `paths.dataDir` + `fs/promises` | 需要 `fs` 能力 |
| `usePromise` / `useCachedPromise` / `useFetch` / `useCachedState` / `useLocalStorage` | 用 `signal` / `resource` / `computed` 自己封装；持久化用 `storage` / `PluginCache` | 没有内置 hooks |
| `fetch` | `fetch` + `network.hosts` | 请求域名必须在 `network.hosts` 里 |
| `runAppleScript` / `runPowerShellScript` / Node `child_process` / `ffmpeg` / `sharp` | 无预置；阶段 4 可选 `process` 白名单 | 没有 Node 与内置 FFmpeg |

### 不能直接迁移的能力

| 能力 | 说明 |
| --- | --- |
| Node.js / npm 包 / `preload.js` | 运行时是沙箱，没有 Node；改写为 TSX + 内置模块 + 宿主 API |
| 屏幕截图、取色、光标位置、模拟键鼠（uTools） | 由 [屏幕与输入](/api/screen) 提供（`screen` 能力）；不再列为不能迁移 |
| 账号、支付、云同步（uTools） | 无 |
| AI 模型 API（Raycast `AI.ask`、uTools `ai()`） | 不提供内置模型调用；`tools` / `mcp` / `skills` 声明可在宿主接入 AI Agent 后生效 |
| 浏览器扩展读标签（Raycast BrowserExtension） | 不支持 |
| 窗口管理（Raycast WindowManagement） | 暂不提供 |
| 内置 OAuth 回调服务（Raycast OAuth） | 用设备码或让用户粘贴回调地址，token 存 `secureStorage` |

## 迁移步骤

1. **建项目、写 `plugin.json`**：`knock init my-plugin` 创建独立项目；为每个命令选好 `mode`，把原来的偏好/参数整理成 `Field`，按用到的 API 申请最小能力集合。
2. **重写界面**：把 React/网页组件改成 TSX 函数组件，组件从 `knock-sdk/ui` 取（`View`、`Text`、`List`、`Input`、`Button`、`Select`、`Switch`、`DatePicker`、`Markdown`…），`signal`/`keymap`/`mount` 与宿主 API 从 `knock-sdk` 取（见 [UI 组件](/components/)）。注意组件体只运行一次，动态数据在 JSX 绑定里读 signal。
3. **替换系统调用**：按上面的对照表把 Node/Electron API 换成宿主 API；网络请求补上 `network.hosts`；文件读写补上 `fs` 根目录。
4. **处理存储**：LocalStorage/dbStorage 换 `storage`；Cache 换 `PluginCache`；uTools 文档库换 `PluginDatabase`。
5. **本地验证**：`knock dev` 热更新调试（保存后视图自动刷新，日志在终端）；`knock build` 构建 `dist/<id>.zip` 验证安装流程，逐条跑触发和权限错误路径。
6. **发布**：按 [构建与发布](/guide/publish) 提交到插件市场。

## 一个对照例子

Raycast：

```tsx
import { List, ActionPanel, Action, showToast, Toast } from "@raycast/api"

export default function Command() {
  const items = [{ id: "1", title: "第一条", text: "hello" }]
  return (
    <List>
      {items.map((item) => (
        <List.Item
          key={item.id}
          title={item.title}
          actions={
            <ActionPanel>
              <Action.CopyToClipboard content={item.text} onCopy={() => showToast({ style: Toast.Style.Success, title: "已复制" })} />
            </ActionPanel>
          }
        />
      ))}
    </List>
  )
}
```

Knock：

```tsx
import { copyText, keymap, mount, showToast, signal } from 'knock-sdk'
import { List, Text, View } from 'knock-sdk/ui'

const items = [{ id: '1', title: '第一条', text: 'hello' }]
const selected = signal(0)

function Command() {
  keymap.bind(
    'enter',
    () => {
      const item = items[selected()] ?? items[0]
      if (!item) return
      void copyText(item.text).then(() => showToast('已复制'))
    },
    { when: 'always' },
  )

  return (
    <View style={{ flex: 1, padding: 12 }}>
      <List
        each={items}
        keyExtractor={(item) => item.id}
        style={{ flex: 1 }}
      >
        {(item, index) => (
          <View
            onPress={() => selected.set(index())}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 10,
              borderRadius: 10,
              backgroundColor: selected() === index() ? '#e8f1ff' : 'transparent',
            }}
          >
            <Text style={{ fontSize: 14 }}>{item().title}</Text>
          </View>
        )}
      </List>
    </View>
  )
}

mount(Command)
```
