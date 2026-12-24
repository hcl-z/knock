# 10. 插件视图的宿主外壳

## 目标

命令视图（`CommandView`）现在是宿主画的固定头部 + 插件 MiniApp 填满剩余空间，插件拿不到三样东西：

1. **输入框**：宿主头部只有返回按钮和标题，插件要搜索只能在自己的 MiniApp 里再画一个 `Input`，样式和交互与启动器不一致。
2. **筛选器**：没有宿主渲染的筛选控件，插件自己画下拉。
3. **右下角动作**：命令视图下底栏根本不渲染，⌘K 面板只有宿主生成的刷新 / 插件设置 / 返回，插件无法贡献动作。

目标是让这三样外壳由宿主渲染、插件声明，插件内容仍然留在自己的 MiniApp 里 —— 对应 Raycast 的 `<List>` 搜索栏 + `searchBarAccessory` + `ActionPanel` 模型。

约束：

- **manifest 零改动**：不在 `plugin.json` 里加任何 UI 字段，全部在命令入口里用 SDK 注册。Raycast 的 `commands[]` 也没有 UI 字段。
- **老插件零变化**：不声明就没有输入框，头部保持现状。
- **不新增 capability**：外壳通道是 view 模式专属，不碰文件、网络、进程。

## 现状

### 命令视图

`CommandView`（`app/lib/shell/views/launcher.tsx:358-422`）头部固定 68px：返回 chevron、命令标题、「开发中」标记、「操作 ⌘K」文字按钮、插件名。没有输入框，没有筛选器。

### 底栏

`app/lib/shell/app-view.tsx:201` 是 `{running() === null && view() !== 'arguments' ? <FooterBar /> : null}` —— 命令视图下底栏不渲染，所以右下角现在只有头部那个「操作 ⌘K」文字按钮。`FooterBar`（`app/lib/shell/components.tsx:780-884`）的玻璃药丸风格可以直接沿用。

### ⌘K 面板

`commandPanelSections()`（`app/lib/shell/actions.ts:358-376`）固定生成刷新 / 插件设置… / 返回，插件无法贡献条目。

### 按键

`app/lib/shell/app-view.tsx:105-118` 的 `up` / `down` 绑定带 `!running()` 条件，命令视图下不绑定，按键全部进 MiniApp。

### MiniApp 边界

MiniApp 是独立原生 `AppView`（`app/ext/plugins-native/src/mini.rs` 持 `Rc<AppView>`），不是宿主 TSX 树的一部分。宿主只能在外围画外壳，不能往里插节点。所以 Raycast 的「React 每次 render 给全量 props」要同构映射成「插件状态变化时重新提交全量声明，宿主整体替换」。

### 可复用的积木

| 积木 | 位置 | 用途 |
| --- | --- | --- |
| host RPC 桥 | `mini.rs` 的 `BRIDGE_RPCS` + `app/lib/shell/host-bridge.ts` 的 `dispatch` | 插件 → 宿主，加一个方法名即可 |
| host event 通道 | `refs.miniRef.command('event', { name, data })` → `app.host().send(event, data)` | 宿主 → 插件，事件名无白名单，通用 |
| 白名单解析范式 | `app/lib/plugins/result.ts` 的 `parsePluginEffect` / `parseMenuBarResult` | 新协议照抄 |
| 弹出面板 | `app/lib/shell/components.tsx:931-1007` 的 `MenuPanel` | 筛选器弹层可直接改用 |
| 快捷键 | `app/lib/plugins/actions.ts` 的 `normalizeShortcut` / `formatShortcut` / `shortcutKeycaps` / `findShortcutConflicts(entries, reserved)` | 字符串格式，已带冲突检测 |
| 时长解析 | `app/lib/plugins/runtime.ts:15` 的 `parseDuration` | `throttle` 复用 |
| 图标解析 | `app/lib/shell/plugin-icons.ts` 的 `resolvePluginIcon` → `PluginIconSpec`（`icon` / `image` / `glyph`） | 图标约定 |
| 能力翻译 | `app/lib/plugins/nsh-caps.ts:11` 的 `hostRpcsFor(capabilities, background)`；`:34` 的 `toNshCapabilities(capabilities, { mode, background })` | 已经拿得到 mode |
| 运行时原语 | `sdk/src/runtime.ts` 再导出 `signal` / `effect` / `keymap` | SDK 的 `bind` 用 `effect` |

## 方案

### 1. 三个独立声明通道

三样东西互不相干，各自一个通道，各自内部全量替换。不用一个大对象把三件事绑在一起 —— 改一个字不必重发另外两块。

```tsx
// src/history.tsx
import { signal } from 'knock-sdk'
import { searchBar, filter, actions, CommonShortcuts } from 'knock-sdk/view'

const [text, setText] = signal('')
const [kind, setKind] = signal('all')
const [busy, setBusy] = signal(false)
const [cursor, setCursor] = signal(0)

// 读到的 signal 变了就重发这一块
searchBar.bind(() => ({
  placeholder: '搜索剪贴板…',
  text: text(),              // 给了 = 受控；删掉这行 = 宿主自持
  loading: busy(),
  throttle: '120ms',
  onChange: setText,
  onKey: (key) => moveCursor(key),   // 'up' | 'down' | 'tab'
}))

filter.bind(() => ({
  tooltip: '类型',
  value: kind(),
  items: KINDS,              // { value, title, icon?, section? }[]
  onChange: setKind,
}))

actions.bind(() => [
  { title: '粘贴', icon: 'lucide:corner-down-left', shortcut: CommonShortcuts.Open, onAction: () => paste(cursor()) },
  { title: '复制', shortcut: CommonShortcuts.Copy, onAction: () => copy(cursor()) },
  { title: '删除', style: 'destructive', section: '危险', onAction: () => remove(cursor()) },
])
```

每个通道两个 API：

| API | 用途 |
| --- | --- |
| `set(value)` | 原语：全量替换，一次性 |
| `bind(fn)` | 包一层 `effect`，`fn` 里读到的 signal 变了自动重发整块；返回 dispose |

`set(null)` / `bind(() => null)` = 撤掉这一块。

关键取舍：

- **回调是声明的字段**，不是另外注册的监听。宿主只认当前这一版声明，命令结束或热更新时整块丢弃，插件不用管反注册。
- **`onAction` 挂在每一项上**。线协议传序号，SDK 负责映射到闭包，插件看不到序号。
- **primary / secondary 由顺序隐含**：第 1 项拿 `↵`，第 2 项拿 `⌘↵`。不写 `primary: true`。
- **`text` 可选**。不声明就是宿主自持，插件只收 `onChange` —— 不需要回声输入的插件不必背这个往返。
- **不需要 `clearSearchBar()`**：受控值里 `text: ''` 就是清空。
- **`throttle` 用时长字符串**（`'120ms'`），和 Knock 现有 `timeout` / `interval` 一致，复用 `parseDuration`。
- **插件自己执行动作**：不设「宿主代执行」通道，插件在 `onAction` 里调 `openUrl` / `Clipboard` / `launchCommand` 就行。

### 2. 线协议

一个 RPC + 四个事件，都走现成通道：

```ts
// 插件 → 宿主
host.call('view.declare', { kind: 'searchBar' | 'filter' | 'actions', rev: number, value: unknown })

// 宿主 → 插件（现有 command('event', …) → host.send，Rust 侧不用改）
search  { rev, text }
filter  { rev, value }
action  { rev, index }
key     { rev, key }
```

`rev` 由 SDK 每次声明自增，宿主在事件里回传，SDK 丢弃过期 `rev` 的事件 —— 否则声明在途时触发的动作会打到错的闭包上。

解析按 `parsePluginEffect` / `parseMenuBarResult` 的范式：`parseSearchBar` / `parseFilter` / `parseActions`，白名单 + 配额，**非法整块拒绝、保留上一版**，不半应用。

### 3. 宿主接线

**协议层**（新文件 `app/lib/plugins/view.ts`，纯函数可单测）：`parseSearchBar` / `parseFilter` / `parseActions` / `viewPrimary` / `viewSecondary` + 配额常量。

**能力**：`hostRpcsFor` 加第三参 `mode`（`toNshCapabilities` 本来就有 `options.mode`），仅 `mode === 'view'` 下发 `view.declare`；`mini.rs` 的 `BRIDGE_RPCS` 加一项；`host-bridge.ts` 的 `dispatch` 用 `handleMiniRpc` 已有的 `plugin` + `commandName` 反查 record，非 view 模式返回 `capability-denied`。不新增 capability。

**状态**（`app/lib/shell/state.ts`）：

```ts
export const viewSearchBar = signal<ViewSearchBar | null>(null)
export const viewFilter = signal<ViewFilter | null>(null)
export const viewActions = signal<ViewAction[]>([])
export const viewFilterOpen = signal(false)
export function clearViewBars(): void
```

`refs` 加 `viewSearchInput: InputRef | null`。清理点：`closeRunning` / `refreshRunning` / `reloadRunning` / `resetLauncher` / `hideLauncher` 调 `clearViewBars()`（热更新后旧外壳必须消失）；`dismissLauncher`（失焦隐藏）保留，与「失焦保留现场」一致。

**头部**（`CommandView`）双形态：

- `viewSearchBar()` 非空 → 输入框形态：返回 chevron + `Input`（`autoFocus`，`refs.viewSearchInput`）+ filter 触发器 + 「操作 ⌘K」
- 为空 → 现有标题头，老插件零变化

filter 触发器文案取当前 option 的 `title`，点击 `viewFilterOpen.set(true)`，弹层复用 `MenuPanel`（`side: 'right'`）。

**底栏**（新 `CommandFooter`）：右下角药丸 = 第 1 个动作（title + `↵` 键帽）+ 分隔线 + 「操作 ⌘K」；无动作时只有「操作 ⌘K」。`app-view.tsx` 另渲染一条 `running() !== null && !running()!.noView` 的分支。

**⌘K 面板**：`commandPanelSections(current)` 追加插件段，按 `section` 分组，`destructive` 走 `C.err`，与宿主段并列。

**按键**：搜索框持焦时 `↵` 触发第 1 个动作；`up` / `down` / `tab` 作为 `key` 事件转给插件（插件的列表在 MiniApp 里，选中态归插件）。转发只在搜索框持焦时生效。Esc 链插两级：`viewFilterOpen()` → 关弹层；`viewSearchBar()` 且文本非空 → 置空并发 `search` 事件，都不关视图。

**快捷键**：用 Knock 现有字符串格式（`'mod+c'` / `'enter'`），复用 `normalizeShortcut` + `findShortcutConflicts(entries, reserved)`。命令视图下宿主占用 `mod+k` / `mod+shift+r` / `mod+,` / `mod+u` / `escape` / `mod+shift+space`；`mod+1/2/3/p` 在 `running()` 时直接 return，不占键。`enter` / `mod+enter` 由顺序隐含分配给第 1、2 个动作，插件显式声明与顺序一致时接受，否则按冲突丢弃。SDK 额外导出 `CommonShortcuts`（`Open` / `Copy` / `Save` / `Refresh` / `MoveUp` / `MoveDown`）语义常量，保证肌肉记忆一致。

**SDK**（新 `sdk/src/view.ts`，根 `nsh.json` 的 `exports` 加 `knock-sdk/view`）：

```ts
searchBar.set / searchBar.bind
filter.set / filter.bind
actions.set / actions.bind
export const CommonShortcuts: { Open; Copy; Save; Refresh; MoveUp; MoveDown; ... }

export type ViewSearchBar = {
  placeholder?: string
  text?: string
  loading?: boolean
  throttle?: string
  onChange?: (text: string) => void
  onKey?: (key: 'up' | 'down' | 'tab') => void
}

export type ViewFilter = {
  tooltip: string
  value?: string
  items: { value: string; title: string; icon?: string; section?: string }[]
  onChange?: (value: string) => void
}

export type ViewAction = {
  title: string
  icon?: string
  style?: 'regular' | 'destructive'
  shortcut?: string
  section?: string
  disabled?: boolean
  onAction?: () => void
}
```

内部实现是 `callHost('view.declare', …)` + `onEvent(name, …)` + `effect`，与现有 `host.ts` / `events.ts` 风格一致。

### 4. 托盘增量

`MenuBarResult` / `MenuBarItem`（`app/lib/plugins/types.ts:283-299`）已经是返回值协议，比组件更简单，缺的补上即可：

- `MenuBarItem` 加 `tooltip`（hover 提示）
- `menu` 数组支持 `{ section: string }` 和 `{ separator: true }` 两种非交互节点
- 返回 `null` / 不返回 = 从托盘移除该命令

**生命周期不照搬 Raycast**：它的 menu-bar 命令按需加载、菜单关闭即卸载；Knock 是常驻 MiniApp（`app/lib/shell/background.tsx`）。常驻更简单且已在用，保留现状。

### 5. 配额与边界

| 项 | 上限 |
| --- | --- |
| filter items | 50（section ≤ 5） |
| actions | 12 |
| title / placeholder / option title | 40 / 60 / 40 字符 |
| 插件快捷键 | 必须可解析；宿主保留键不可抢占，冲突的不注册 |

- 插件名常驻头部或底栏（开发插件带「开发中」），插件不能隐藏
- 只接受 `title` / `icon` / `shortcut` / `style` 四个可展示字段，图标过 `resolvePluginIcon`，不接受颜色尺寸
- 只在命令视图内：外壳随 `running` 存在，退出即清；no-view / menu-bar / service 拿不到 `view.declare`

## 分阶段

1. **通路**：`view.ts` 解析与配额、`hostRpcsFor` 按 mode 下发、`mini.rs` 的 `BRIDGE_RPCS`、`host-bridge.ts` 的 `dispatch`、三个 signal 与 `clearViewBars()`；`actions` 先落 ⌘K 面板。
2. **底栏**：`CommandFooter` + 快捷键注册与冲突处理。
3. **搜索框与筛选器**：`CommandView` 双形态头部、filter 弹层、按键转发、Esc 链两级。
4. **SDK 与文档**：`sdk/src/view.ts`、`CommonShortcuts`、根 `nsh.json` 的 `exports`、`website/` 插件开发文档。
5. **托盘增量**：`tooltip` / `{ section }` / `{ separator: true }`；`alternate`（⌥ 变体）视原生托盘支持再定。

## 验收

- 不声明任何外壳的旧插件，命令视图与现在完全一致。
- 声明 `searchBar` 的插件：头部出现输入框，敲字时插件收到 `onChange`，声明 `text` 时输入框回声插件给的值。
- 声明 `filter` 的插件：头部出现筛选触发器，选中后插件收到 `onChange`；50 个以上选项被截断。
- 声明 `actions` 的插件：右下角药丸显示第 1 个动作和 `↵`，⌘K 面板出现按 `section` 分组的插件段；`destructive` 用错误色。
- 插件快捷键与 `mod+k` / `mod+,` / `mod+shift+r` 冲突时不注册，⌘K 面板里标出冲突，宿主键仍可用。
- 热更新（`refreshRunning` / `reloadRunning`）后旧外壳消失，插件重新 `bind` 后恢复。
- 非 view 模式调用 `view.declare` 返回 `capability-denied`。
- 非法声明整块拒绝、保留上一版，不半应用。
- `nsh build`、`nsh test` 通过；`app/lib/plugins/view.test.ts` 覆盖白名单、配额、primary / secondary 序号、快捷键冲突。

## 风险与取舍

- **焦点与按键是全案前提**：宿主 `Input` 与原生 `AppView` 之间能否来回切焦点、按键能否转发，未验证前不要开工（见 [`tech-verification.md`](./tech-verification.md) V17 / V18）。
- **运行时校验取代安装时校验**：manifest 不声明，代价全落在运行时。`parseX` 必须原子应用（非法整块拒绝、保留上一版），否则插件半途改坏声明会让外壳卡在中间态。
- **插件管理与市场看不到外壳信息**：与 Raycast 一致，可接受。
- **快捷键用字符串而非 Raycast 的 `{ modifiers, key }`**：为一个新格式再写一套解析和跨平台分支不划算，复用 `normalizeShortcut` 即可。
- **`rev` 往返在高频输入下的可靠性**：连续输入时声明与事件交错，需要 SDK 严格丢弃过期 `rev`。
- **首帧形态**：插件首次声明前头部是标题形态，切换可能闪动，尽量等 `ready` 事件再切。
- **底栏遮挡**：加右下角药丸后 MiniApp 可用高度变小，插件用 flex 布局应能自适应，需实测不裁切。

## 需要先验证

对应 [`tech-verification.md`](./tech-verification.md) V17–V23：焦点切换、按键转发、首帧形态、底栏遮挡、`MenuPanel` 图标三态、`rev` 往返、原生托盘分隔线与分组标题。

## 落地后同步的架构文档

- `docs/shell.md`：命令视图双形态头部、`CommandFooter`、⌘K 插件段、Esc 链新增两级
- `docs/plugins.md`：外壳声明协议、`view.declare` 与四个事件、托盘菜单非交互节点
- `docs/background-and-native.md`：`view.declare` host RPC
