# 系统与上下文

从 `knock-sdk` 导入；系统壳、文件对话框、通知，以及读取选中文本、前台应用、已安装应用等上下文。屏幕截图、取色与模拟键鼠见 [屏幕与输入](/api/screen)；子进程见下方「子进程」。

```ts
import {
  open,
  openUrl,
  openPath,
  showInFinder,
  trash,
  pickFiles,
  pickFolder,
  pickImages,
  pickSavePath,
  showNotification,
  getSelectedText,
  getSelectedFinderItems,
  getFrontmostApplication,
  getFrontmostWindow,
  getApplications,
} from 'knock-sdk'
```

## 速查表

| API | 返回 | 需要 capability | 平台 |
| --- | --- | --- | --- |
| `open(target)` | `Promise<void>` | `openUrl` 或 `fs.read` | 全平台 |
| `openUrl(url)` | `Promise<void>` | `openUrl` | 全平台 |
| `openPath(path)` | `Promise<void>` | `fs.read` | 全平台（桌面） |
| `showInFinder(path)` | `Promise<void>` | `host: ["reveal"]` | 全平台（桌面） |
| `trash(paths)` | `Promise<void>` | `fs.write` | 全平台 |
| `pickFiles(options?)` | `Promise<string[]>` | `picker` | macOS 首期（原生面板返回绝对路径），其余 `unsupported` |
| `pickFolder()` | `Promise<string \| null>` | `picker` | macOS 首期，其余 `unsupported` |
| `pickImages(options?)` | `Promise<string[]>` | `picker` | 全平台 |
| `pickSavePath(options?)` | `Promise<string \| null>` | `picker` | 桌面端 |
| `showNotification(options)` | `Promise<void>` | `notifications` | 全平台 |
| `getSelectedText()` | `Promise<string>` | `selection` | macOS |
| `getSelectedFinderItems()` | `Promise<{ path: string }[]>` | `selection` | macOS（查询访达当前选中项，不要求访达在前台） |
| `getFrontmostApplication()` | `Promise<Application \| null>` | `selection` | macOS；返回启动器唤起前的应用 |
| `getFrontmostWindow()` | `Promise<WindowInfo \| null>` | `selection` | macOS；标题需要辅助功能授权 |
| `getApplications()` | `Promise<Application[]>` | `apps` | 全平台；图标为 data URL |

## open

- **类型**：`(target: string) => Promise<void>`；`target` 是 URL 时调 `openUrl`，否则按路径调 `openPath`

```ts
await open('https://example.com')
await open('/Users/me/Downloads/report.pdf')
```

## openUrl

- **类型**：`(url: string) => Promise<void>`
- **需要 capability**：`openUrl`

用默认程序打开链接。

## openPath

- **类型**：`(path: string) => Promise<void>`
- **需要 capability**：`fs.read`（覆盖该路径）

用默认程序打开本地文件或目录。

## showInFinder

- **类型**：`(path: string) => Promise<void>`
- **需要 capability**：`host: ["reveal"]`

在文件管理器中显示并选中文件（Finder / 资源管理器 / 默认文件管理器）。

```ts
await showInFinder('/Users/me/Downloads/report.pdf')
```

## trash

- **类型**：`(paths: string | string[]) => Promise<void>`
- **需要 capability**：`fs.write`（覆盖路径）

移到回收站 / 废纸篓。

## pickFiles

- **类型**：`(options?: { multiple?: boolean; extensions?: string[] }) => Promise<string[]>`
- **需要 capability**：`picker`
- **返回**：选中的文件绝对路径；取消返回 `[]`

## pickFolder

- **类型**：`() => Promise<string | null>`
- **需要 capability**：`picker`
- **返回**：选中的目录路径；取消返回 `null`

## pickImages

- **类型**：`(options?: { multiple?: boolean }) => Promise<string[]>`
- **需要 capability**：`picker`
- **返回**：选中图片的 data URL 列表

## pickSavePath

- **类型**：`(options?: { defaultName?: string; extensions?: string[] }) => Promise<string | null>`
- **需要 capability**：`picker`
- **返回**：用户选择的保存路径；取消返回 `null`。只返回路径，写文件仍需 `fs.write`

## showNotification

- **类型**：`(options: { id: string; title: string; body?: string }) => Promise<void>`
- **需要 capability**：`notifications`

发系统通知；同一 `id` 会替换上一条。

## getSelectedText

- **类型**：`() => Promise<string>`
- **需要 capability**：`selection`
- **平台**：macOS 首期

当前应用里选中的文本；没有选中时抛 `not-found`。首次调用可能触发系统辅助功能授权。

```ts
try {
  const text = await getSelectedText()
  await copyText(text.toUpperCase())
} catch (error) {
  showToast({ title: '没有选中的文本', tone: 'err' })
}
```

## getSelectedFinderItems

- **类型**：`() => Promise<{ path: string }[]>`
- **需要 capability**：`selection`
- **平台**：macOS

访达里选中的文件；访达没有选中项时返回空数组。不需要访达在前台。

## getFrontmostApplication

- **类型**：`() => Promise<{ name: string; path?: string; bundleId?: string } | null>`
- **需要 capability**：`selection`
- **平台**：macOS 完整，其他平台返回有限字段

## getFrontmostWindow

- **类型**：`() => Promise<{ application: string; title: string } | null>`
- **需要 capability**：`selection`
- **平台**：macOS

启动器唤起前的应用与窗口标题（标题拿不到时为 `''`；窗口标题读取需要辅助功能授权）。

## 子进程（process 能力）

`runProcess` 与 `spawnProcess` 包装宿主进程模块，需要 manifest 声明 `process` 能力（高风险，可选）：

```ts
import { runProcess, spawnProcess } from 'knock-sdk'

const out = await runProcess('ffmpeg', ['-version'])
console.log(out.stdout)

const child = spawnProcess('ffmpeg', ['-i', 'input.mp4', 'output.png'], { lines: true })
child.on('stdout', (line) => console.log(line))
child.on('exit', ({ code }) => console.log('exit', code))
```

| API | 说明 |
| --- | --- |
| `runProcess(command, args?, options?)` | 运行到结束，返回 `{ code, signal, stdout, stderr }`；默认 30 秒超时 |
| `spawnProcess(command, args?, options?)` | 启动子进程并返回 `ChildProcess`，用 `on('stdout' / 'stderr' / 'exit')` 订阅，`write` / `end` / `kill` 控制 |

- 只能执行 `process.execute` 白名单中的可执行文件，不能执行 shell 命令。
- `options.cwd` 必须落在 `fs.write` 允许的根内；环境变量只包含最小集合加上 `process.env` 声明的变量。
- 失败统一抛 `PluginError`：未授权为 `capability-denied`，超时为 `timeout`。
- 不带 `process` 能力调用会得到 `capability-denied`。

## getApplications

- **类型**：`() => Promise<{ name: string; path: string; icon?: string }[]>`
- **需要 capability**：`apps`

已安装应用列表。
