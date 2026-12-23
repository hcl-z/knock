# 9. 设置项接上功能

## 目标

设置页（通用 / 外观 / 快捷键 / 插件 / 关于）里现在有一批开关只是把值写进 `app-settings.json`，没有任何代码读它；另有两个原本生效的开关在改版后从设置页消失了。这份方案逐项评估现状，定出分阶段接法、验收点和要产品拍板的语义。

不改动设置页的版式，也不新增设置分区；只补入口、接功能、删掉没有后端的项。

## 现状

设置模型在 `app/lib/app-settings.ts`，落盘在数据目录的 `app-settings.json`（`state.ts` 的 `appSettingsFile`），写入入口是 `data.ts` 的 `setAppSetting`（改信号 + 异步写文件），`⌘K` 面板的「恢复默认设置」走 `resetAppSettings`（重置信号 + 写文件）。

三类情况：

- **已生效**：外观的主题（`theme.ts` 按 `appSettings().theme` 选调色板）、行高密度与命令说明/来源（`results.tsx` 读 `density` / `showSubtitle` / `showSource`）、插件的卸载与「前往插件市场」、关于的检查更新与复制诊断信息、插件设置子页（`settings.ts` 的草稿 + `saveSettings`）。
- **只存不读**：通用的全局快捷键、登录时启动、窗口位置、运行命令后隐藏窗口、界面语言、自动更新插件、匿名使用统计、TinyPNG API Key；快捷键分区的每命令快捷键；插件分区的启用开关。
- **生效但没有入口**：`dismissOnBlur`（`App.tsx` 的 `onFocusChange` 在用）、`pinyinSearch`（`commands.ts` 里命令 / 插件 / App 三处匹配在用）。

已经核实可用的平台能力：

| 能力 | 出处 |
| --- | --- |
| `GlobalShortcut.register(shortcut, onPress): Promise<boolean>` / `unregister` / `unregisterAll` | `nsh/desktop`；`background.tsx` 的 `installShellHooks` 现在固定注册 `SHORTCUT = 'mod+shift+space'`，托盘「打开启动器」显示同一个常量 |
| 快捷键规范化与冲突检测 `normalizeShortcut` / `formatShortcut` / `shortcutKeycaps` / `findShortcutConflicts` / `RESERVED_SHORTCUTS` | `lib/plugins/actions.ts`；`ActionsPanel` 已在用 |
| `Application.launchAtLogin(): Promise<boolean>` / `setLaunchAtLogin(enabled)` | `nsh/desktop`；`app/nsh.json` 已声明 `capabilities.application: true` |
| `WindowRef.setBounds({ origin, size, animated })` / `center()` / `state()`（含 `bounds`、`display`）；`displays()`（`bounds` / `visibleBounds` / `primary` / `cutouts`） | `nsh/desktop`；主窗口现在 `defaultPosition="center"`、`movable={false}`、`ref` 里调一次 `win.center()` |
| 显示器与光标：`Screen.displays()`（`bounds` / `workArea`）、`Screen.cursor()` | 原生扩展 `plugins-native`，Shell 侧封装是 `native-extras.ts` 的 `screenDisplays()` / `screenCursor()`，只有 macOS 有实现 |
| `t()` / `setLocale()` / `addTranslations()` / `availableLocales()` | `nsh/i18n`；app 没有 `locales/` 目录（`.nsh/types/nsh/translations.d.ts` 是空的），文案全是硬编码中文 |
| 升级检查 `checkForUpdates(manual)`（先查 OTA 包，再查整包） | `lib/shell/updates.ts`；`App.tsx` 启动时静默调一次 |
| 市场安装链路 `searchMarket` / `planMarketInstall` / `verifyMarketTrust` / `installMarketPlugin` | `lib/plugins/market.ts`、`lib/shell/market.ts` |

## 逐项评估

可行性：✅ 完全可做；🟡 需要补机制；⚠️ 工作量大或跨仓库；❌ 暂无后端。

### 通用

| 设置项 | 现状 | 可行性 | 做法与依赖 |
| --- | --- | --- | --- |
| 全局快捷键 | 只存 keycap 数组（`hotkey`，默认 `['⌥','Space']`）；实际注册的是写死的 `mod+shift+space` | ✅ | 新增 keycaps → nsh keystroke 的纯函数（复用 `normalizeShortcut`），设置变更时 `unregister` 旧值再 `register` 新值；`register` 返回 `false`（被占用）时提示并保留旧值；托盘菜单项改读设置。默认值与现在实际注册的快捷键不一致，接功能前要先定默认值或做迁移 |
| 登录时启动 | 只存 `launchAtLogin` | ✅ | 开关变更时调 `Application.setLaunchAtLogin(enabled)`；进入设置时用 `Application.launchAtLogin()` 读系统真实状态回填；不在每次启动时写系统设置 |
| 窗口位置 | 只存 `windowPos`（`center` / `top` / `cursor`）；主窗口固定居中、不可拖 | 🟡 | 显示启动器时按 `displays()` 算出原点后 `setBounds({ origin })`；`cursor` 需要光标坐标，nsh 侧没有光标 API，只能用原生 `Screen.cursor()`（仅 macOS），其他平台回落到 `center`。几何规则待产品定；与方案 3 的「记住窗口位置」重叠，要先合并 |
| 运行命令后隐藏窗口 | 只存 `hideAfterRun`；隐藏发生在 `openFileRow`、`copyClipboardPaths`、`openWidget` 和 `applyPluginEffect`（`closeLauncher` / `paste` / `hud`）里的 `hideLauncher()`；`openApp` 不隐藏；view 命令是内嵌 MiniApp，隐藏窗口即卸载视图 | 🟡 | 在这些隐藏点统一读设置，并按命令模式区分语义（待产品定） |
| 界面语言 | 只存 `language`（`zh-CN` / `en`）；没有 `locales/`，文案全硬编码 | ⚠️ | `nsh/i18n` 可用，但要先全量抽 key（设置页、结果行、动作面板、托盘、toast、确认框、更新胶囊、插件设置页）；`updates.ts` 里写死的 `checkForUpdate({ locale: 'zh-CN' })` 也要跟着走 |
| 自动更新插件 | 只存 `autoUpdate`；启动时无条件 `checkForUpdates()` | 🟡 | 拆成两件事：① 应用升级检查开关（启动时是否静默检查，Phase 1）；② 插件静默更新（走市场索引，Phase 2） |
| 匿名使用统计 | 只存 `analytics`；代码里没有任何上报 | ❌ | 无后端。要么定方案（事件、端点、脱敏、默认值），要么从设置页移除 |
| TinyPNG API Key | 只存 `tinypngKey`；插件 manifest 只有 `outputDir` 偏好，代码走 `tinypng.com/backend/opt/store` + `opt/process`，不带 API Key | ⚠️ | 跨仓库：要么在 `knock-plugins` 给插件加 `password` 偏好并改走 `api.tinify.com`（宿主 `nsh.json` 的网络白名单已有 `api.tinify.com` / `*.tinify.com`），宿主设置页删掉这一行；要么直接删掉。输入框的 `value` 现在在组件体里读，改的时候一并改成绑定 |

### 外观

| 设置项 | 现状 | 可行性 | 做法与依赖 |
| --- | --- | --- | --- |
| 主题（浅色 / 深色 / 跟随系统） | 已生效 | ✅ | 无 |
| 行高（舒适 / 紧凑） | 已生效 | ✅ | 无 |
| 显示命令说明 | 已生效 | ✅ | 无 |
| 显示命令来源 | 已生效 | ✅ | 无 |

### 快捷键

| 设置项 | 现状 | 可行性 | 做法与依赖 |
| --- | --- | --- | --- |
| 每命令快捷键 | `hotkeys` 只存 `Record<命令 id, string[]>`（命令 id 是 `<插件 id>:<命令名>`，默认给了三条），没有任何注册 | 🟡 | 注册到 `GlobalShortcut`；注册前用 `findShortcutConflicts` 做冲突检测并在设置行上提示；`RESERVED_SHORTCUTS` 要扩成「当前全局快捷键 + 入口 keymap 绑定（`mod+k` / `mod+p` / `mod+,` / `mod+u`）+ 动作面板快捷键」；service 命令不进命令索引（`buildCommandIndex` 已过滤），快捷键分区里本来就不会出现；插件禁用或卸载时注销 |

### 插件

| 设置项 | 现状 | 可行性 | 做法与依赖 |
| --- | --- | --- | --- |
| 启用开关 | `disabledPlugins` 只在 `commandRecords()`（`data.ts`）里过滤。调度（`reconcileScheduler`）和菜单栏命令（`runMenuBarCommand`）经 `commandRecords()` 查找，插件列表重新应用后禁用插件会被跳过；但 `setPluginEnabled` 只写设置、不重新应用插件列表，已建好的调度任务和已启动的菜单栏命令照旧跑。`startPluginServices`、`refreshTray`、`widgetRecords()`、`WidgetHost` 直接遍历 `plugins()`，禁用后 service、托盘菜单项、小组件入口和已打开的小组件照常运行 | 🟡 | 这些入口按启用状态过滤；禁用时停掉该插件的 service、进行中的后台运行、已打开的小组件和运行中的 view 命令；切换后重新走 `applyPluginList()` |
| 卸载 | 已生效：删插件目录、钥匙串 service（`knock:<插件 id>`）、普通与安全偏好 | 🟡 | 残留 `usage.json` 条目、`hotkeys` / `disabledPlugins` 里的 id、插件自己的数据目录；清理范围并入方案 7 |
| 前往插件市场 | 已生效（`openMarket`） | ✅ | 无 |
| 插件设置子页 | 已生效（草稿 + 保存） | ✅ | 无 |

### 关于

| 设置项 | 现状 | 可行性 | 做法与依赖 |
| --- | --- | --- | --- |
| 检查更新 | 已生效（`checkForUpdates(true)`） | ✅ | 无 |
| 复制诊断信息 | 已生效 | ✅ | 无 |

### 改版后消失的入口

| 设置项 | 现状 | 可行性 | 做法与依赖 |
| --- | --- | --- | --- |
| 失焦时关闭 | `dismissOnBlur` 仍在模型里、默认开，`App.tsx` 的 `onFocusChange` 在用；设置页没有这一行 | ✅ | 在通用或外观分区补一行开关 |
| 拼音搜索 | `pinyinSearch` 仍在模型里、默认开，`commands.ts` 的命令 / 插件 / App 三处匹配在用；设置页没有这一行 | ✅ | 补一行开关 |

## 分阶段

### Phase 1：无新依赖，立即可做

| 改动模块 | 内容 |
| --- | --- |
| `lib/plugins/actions.ts`（或新的纯逻辑模块） | keycaps → nsh keystroke；窗口位置几何；冲突检测的保留键集合 |
| `lib/shell/background.tsx` | `installShellHooks` 按设置注册全局快捷键并提供重注册入口；`startPluginServices` / `refreshTray` / `widgetRecords()` 按启用状态过滤；提供「停掉某插件的 service / 后台运行 / 已打开小组件」 |
| `lib/shell/data.ts` | `setAppSetting` / `setPluginEnabled` / `resetAppSettings` 之后触发对应副作用；`setPluginEnabled` 重新应用插件列表 |
| `lib/shell/state.ts` | `showLauncher` 里应用窗口位置；`SHORTCUT` 常量改成读设置 |
| `lib/shell/commands.ts` | 各隐藏点读 `hideAfterRun` |
| `App.tsx` | 启动时的静默升级检查受开关控制 |
| `lib/shell/views/settings.tsx` | 补「失焦时关闭」「拼音搜索」两行；全局快捷键录制后立即生效并提示占用 |

验收点：

- 失焦时关闭、拼音搜索在设置页可切换，关掉后行为立刻变化（失焦不再隐藏；拼音不再命中）。
- 改全局快捷键后立即生效，托盘菜单显示新值；被系统占用时提示并保留旧值；重启后仍是设置里的值。
- 登录时启动的开关与系统「登录项」一致：打开后系统里出现 Knock，关掉后消失；在系统设置里改掉后回到设置页看到的是系统状态。
- 窗口位置三种取值各自落在预期位置；拔掉外接显示器后不落在屏幕外。
- 运行命令后隐藏窗口按定好的语义生效；关掉后对应场景保留窗口。
- 禁用插件后：搜索结果、调度、菜单栏命令、service、托盘菜单项、小组件入口都没有它，已打开的小组件和运行中的命令被关掉；重新启用后恢复。
- 关掉应用升级检查后启动不再静默检查；打开后恢复；「检查更新」手动入口始终可用。

风险与边界：

- **默认值与现状不一致**：`DEFAULT_APP_SETTINGS.hotkey` 是 `['⌥','Space']`，现在实际注册的是 `mod+shift+space`。接功能后启动会改成注册 ⌥Space，必须先定默认值或做一次性迁移。
- **恢复默认设置要一起接**：`resetAppSettings`（⌘K 面板）现在只重置信号和文件，接功能后必须走同一套副作用（重注册快捷键、同步登录启动、窗口位置归位、插件列表重新应用）。
- **快捷键注册失败会失去唤起入口**：保留托盘图标与 `knock://` deeplink 两条唤起路径，失败必须提示。
- **裸 F 键**：`HotkeyRecorder` 允许只按 F 键，`normalizeShortcut` 要求至少一个修饰键；`GlobalShortcut.register` 是否接受无修饰键未验证，实现前确认。
- **Linux 走桌面 portal**：`GlobalShortcut.register` 在 Linux 上可能要求用户确认或由桌面改键，注册结果要按 `false` 处理。
- **`setLaunchAtLogin` 只在用户切换时调用**，不在每次启动时写系统设置；macOS 上用户可能在系统「登录项」里撤销，`launchAtLogin()` 会返回 `false`。
- **窗口位置与方案 3 重叠**：方案 3 要做「可拖动 + 记住位置」，本方案的 `windowPos` 是每次按规则重算。两者要么合并成一套（规则位置 + 记住位置二选一），要么先做方案 3。
- **隐藏窗口会卸载 view 命令**：view 命令是内嵌 MiniApp，隐藏即卸载，插件状态丢失；`hideAfterRun` 对 view 的语义要在决策里定死。

### Phase 2：每命令快捷键、插件静默更新、TinyPNG Key、卸载清理

| 改动模块 | 内容 |
| --- | --- |
| `lib/shell/background.tsx` | 按 `hotkeys` 注册 / 注销每命令全局快捷键，回调走 `runCommandAction`；插件禁用、卸载、开发插件断开时注销 |
| `lib/plugins/actions.ts` | 冲突检测覆盖全局快捷键、入口 keymap、动作面板快捷键与每命令快捷键 |
| `lib/shell/views/settings.tsx` | 快捷键分区按命令显示冲突原因（复用 `SHORTCUT_CONFLICT_LABELS`），冲突项不注册 |
| `lib/shell/market.ts` | `installMarketPlugin` 的静默变体：不占用 `marketBusy`、不弹 toast、不改市场视图状态，失败只写日志 |
| `lib/shell/install.ts` | 卸载时清 `usage.json` 条目与 `appSettings` 里的 `hotkeys` / `disabledPlugins` id |

验收点：

- 给命令设快捷键后，在任意应用里按下即运行该命令；与全局快捷键、入口快捷键、动作面板快捷键冲突时设置行提示原因且不注册。
- 插件禁用或卸载后，它的命令快捷键立即失效。
- 打开插件静默更新后，启动时把已安装且市场有更新的插件更新到新版，不弹提示、不打断正在运行的命令；失败不影响启动。
- 卸载插件后，`usage.json`、`app-settings.json` 里不再有它的痕迹。

风险与边界：

- **每命令快捷键是全局注册**：数量随插件增长，注册失败（被别的应用占用）要能提示；不要用 `unregisterAll` 一次性清空（会连全局快捷键一起掉）。
- **静默更新的范围要产品定**（见决策）；至少要跳过禁用插件、正在运行的命令、签名或审核校验不过的包。
- **静默更新会替换版本目录**：现有安装链路是 staging + 备份 + 原子替换并保留 `previous` 用于回滚，静默路径必须复用，不能另写一套。
- **TinyPNG Key 跨仓库**：宿主不能单方面让插件用上 Key，删除这一行是最省事的收尾。

### Phase 3：界面语言与匿名统计

| 改动模块 | 内容 |
| --- | --- |
| 新增 `app/locales/` | rust-i18n 格式的翻译文件；`.nsh/types/nsh/translations.d.ts` 由 nsh 生成，key 与 `%{name}` 参数会做类型检查 |
| 全部视图与 Shell 模块 | 文案抽成 key：设置页、结果行、动作面板、托盘菜单、toast、确认框、更新胶囊、插件设置页 |
| `lib/shell/updates.ts` | `checkForUpdate({ locale })` 跟随当前语言 |
| `lib/shell/views/settings.tsx` | 界面语言选项按 `availableLocales()` 渲染；匿名统计按决策保留或移除 |

验收点：

- 切到英文后界面全部是英文，没有 `<locale>.<key>` 形式的缺 key 文案；切回中文与现在一致。
- 托盘菜单、toast、系统通知里的文案跟随语言。
- 匿名统计：保留则能说明发什么、发到哪、默认关；移除则设置页和模型里都不再有这一项。

风险与边界：

- **抽 key 是全量改动**：所有硬编码中文都要过一遍，插件 manifest 里的标题/描述属于插件数据，不在宿主翻译范围内。
- **切换语言可能要重启**：`Application.restart()` 是「下次启动生效」的手段，切换时是否立即重启要产品定。
- **匿名统计没有后端**：在端点和事件范围定下来之前，这一项不应该留在设置页。

## 需要产品决策

1. **窗口位置的几何规则**：`top` 距可见区域顶部多少（固定点数还是屏高比例）、水平居中于哪块屏（光标所在屏 / 主屏 / 窗口当前所在屏）；`cursor` 是窗口中心对齐光标还是左上偏移、光标贴边时如何夹紧；换屏或拔屏后是否回落 `center`。
2. **`hideAfterRun` 的语义**：view 命令（隐藏即卸载视图）是否受开关控制；插件显式要求的 `closeLauncher` / `paste` / `hud` 是否覆盖开关；trigger 运行、文件行、剪贴板行、小组件、App 行（现在不隐藏）各自怎么算。
3. **自动更新插件**：拆成「应用升级检查开关」和「插件静默更新」后的范围与策略——只更新从市场安装的插件还是含内置插件；是否跳过禁用插件和运行中的命令；后台直接装还是先提示；失败是否提示；检查时机（启动 / 定时）。
4. **界面语言**：是否真的做英文；跟随系统还是强制指定；切换后是否立即重启；插件标题与描述是否翻译。
5. **匿名使用统计**：保留 UI 还是移除；保留的话发什么事件、发到哪个端点、怎么脱敏、默认开关是什么。
6. **TinyPNG API Key**：同步到插件（改 `knock-plugins` 的 manifest 与请求方式）还是从设置页删除。

## 测试计划

| 类别 | 做法 |
| --- | --- |
| 纯函数单测 | `app/lib/**/*.test.ts`（`nsh test`）：keycaps → nsh keystroke（修饰键顺序、F 键、标点、`+` / `-` 这类与分隔符同形的键、非法组合返回空）；窗口位置计算（各屏 `bounds` / `visibleBounds`、贴边夹紧、跨屏）；快捷键冲突（在 `actions.test.ts` 现有用例基础上覆盖全局快捷键与入口 keymap 的冲突） |
| 设置 UI 走查 | 沿用 `scripts/ui-walkthrough.sh`（`nsh test UiWalkthrough.test.tsx --target macos`）与 `AuditSettings.test.tsx`，种子来自 `AuditSettings.tsx` + `AuditSeed.ts`；补断言：五个分区仍能切换、新增开关可切换、值写进 `app-settings.json`、冲突与占用提示可见 |
| 后台生命周期 | 禁用插件后 service、托盘菜单项、小组件入口、已打开小组件都不存在，调度与菜单栏命令不再运行；重新启用后恢复；运行中的 view 命令被关闭。调度器纯逻辑已有 `scheduler.test.ts` 可参照，状态断言参照 `state.test.ts` |
| i18n 回归 | 抽 key 后中英文各跑一遍走查截图，检查没有缺 key 文案；`nsh build` 的类型检查会挡住不存在的 key 与参数 |

## 验收

- 设置页里每一项要么真的生效，要么在 Phase 3 结束前被移除；没有只写不读的项。
- 「恢复默认设置」后所有副作用与逐项切换一致。
- 关闭应用再启动，设置值与系统状态（快捷键注册、登录项、窗口位置、插件启用）一致。

## 风险与取舍

- **快捷键、登录启动、窗口位置都要区分「用户切换时调用」和「启动时读取」**：系统状态可能被别人改，启动时不要覆盖用户的选择。
- **Phase 1 里唯一有平台差异的是窗口位置**：`cursor` 依赖 macOS 原生模块，其他平台回落到 `center`，设置项在非 macOS 上要说明。
- **Phase 3 是全量文案改动**，收益取决于是否真要英文；不做英文就只移除语言选项，不抽 key。
- **本方案不改设置页版式**：新增入口放在现有分区内，删项同步删模型字段与解析。
