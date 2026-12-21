# 剪贴板

从 `knock-sdk` 导入；需要 `capabilities.clipboard`，后台服务（`service`）里读写需要 `clipboardWatch`。所有函数返回 Promise，失败抛 `PluginError`。

```ts
import { copyText, copyImage, copyFiles, readText, readImage, readFiles, paste } from 'knock-sdk'
```

## 速查表

| API | 返回 | 说明 |
| --- | --- | --- |
| `copyText(text)` | `Promise<void>` | 写入文本 |
| `copyImage(image)` | `Promise<void>` | 写入图片（data URL 或 `readImage` 返回的 url） |
| `copyFiles(paths)` | `Promise<void>` | 写入文件（macOS 首期，其他平台 `unsupported`） |
| `readText()` | `Promise<string>` | 读文本，没有时返回 `''` |
| `readImage()` | `Promise<{ url, size } \| null>` | 读图片，没有时返回 `null` |
| `readFiles()` | `Promise<string[]>` | 文件管理器里复制的本地文件路径 |
| `paste(content?, options?)` | `Promise<void>` | 写剪贴板 + 关闭启动器 + 粘贴回前一个应用 |

## copyText

- **类型**：`(text: string) => Promise<void>`
- **需要 capability**：`clipboard`

## copyImage

- **类型**：`(image: string) => Promise<void>`
- **需要 capability**：`clipboard`

`image` 可以是 base64 data URL，也可以是 `readImage()` 返回的 `url`。

## copyFiles

- **类型**：`(paths: string[]) => Promise<void>`
- **需要 capability**：`clipboard`
- **平台**：macOS 首期；其他平台返回 `unsupported`

把本地文件放到剪贴板，用户可以直接粘贴到文件管理器或支持文件粘贴的应用。

## readText

- **类型**：`() => Promise<string>`
- **需要 capability**：`clipboard`

剪贴板里的文本；没有文本时返回 `''`。

## readImage

- **类型**：`() => Promise<{ url: string; size: { width: number; height: number } } | null>`
- **需要 capability**：`clipboard`

剪贴板里的图片；没有时返回 `null`。返回的 `url` 可以直接给 `Image` 的 `src` 或 `fetch`。

## readFiles

- **类型**：`() => Promise<string[]>`
- **需要 capability**：`clipboard`

剪贴板里的本地文件路径（在文件管理器里复制文件）；没有时返回 `[]`。

## paste

- **类型**：`(content?: string | { text?: string; image?: string; files?: string[] }, options?: { closeLauncher?: boolean }) => Promise<void>`
- **需要 capability**：`clipboard`

写入 `content`（省略时不改剪贴板），关闭启动器并请求向目标应用发送一次粘贴（`options.closeLauncher` 默认 `true`）。

```ts
import { copyText, paste } from 'knock-sdk'

// 两步：写剪贴板 + 关闭启动器 + 粘贴
await copyText('替换后的文本')
await paste()

// 一步
await paste('替换后的文本')
await paste({ image: dataUrl })
```

- 合成粘贴在 macOS 上需要辅助功能权限才能发送 `Cmd+V`；没有权限时只完成“复制 + 关闭 + 还焦点”，并提示一次授权说明。
- Windows / Linux 暂不支持合成粘贴，退化为复制并关闭。
- 不提供按偏移读取历史剪贴板（如 Raycast 的 `offset`）；需要历史记录请自己监听并保存（参见 [示例](/resources/examples)）。
