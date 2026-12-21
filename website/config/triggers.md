# 触发器配置

命令的 `triggers` 数组决定它在什么情况下出现在启动器结果里：关键词、文本、文件、图片、活动窗口。命中后启动器显示对应的结果行，运行时通过 `commandContext().trigger` 拿到上下文。

```json
{
  "triggers": [
    { "type": "keyword", "value": "json", "label": "格式化 JSON" },
    { "type": "text", "match": { "pattern": "^\\s*[\\[{]", "minLength": 2 }, "label": "格式化 JSON" },
    { "type": "files", "extensions": ["json"], "label": "格式化 JSON" },
    { "type": "image", "label": "处理图片" },
    { "type": "window", "match": { "applications": ["Xcode"], "title": ".*\\.swift$" }, "label": "在编辑器打开" }
  ]
}
```

所有触发器共有的字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `type` | string | `keyword` / `text` / `files` / `image` / `window` |
| `label` | string | 结果行显示的文字（可选） |

## keyword

- **类型**：`{ type: 'keyword'; value: string; label?: string }`
- **需要 capability**：无

用户输入关键词时出现。

| 字段 | 说明 |
| --- | --- |
| `value` | 关键词，长度 1–80；不区分大小写，支持拼音 |
| `label` | 结果行文字 |

命令的 `keywords` 也能被搜到；`keyword` 触发器的结果带 `label`，排在普通关键词匹配之前。

## text

- **类型**：`{ type: 'text'; match?: TextMatch; label?: string }`
- **需要 capability**：无

对搜索框里的文本做正则或长度匹配。

| 字段 | 说明 |
| --- | --- |
| `match.pattern` | 正则；省略时不看内容 |
| `match.minLength` / `match.maxLength` | 文本长度范围 |
| `label` | 结果行文字，缺省为 `文本：<前 30 个字符>` |

`context.trigger` 为 `{ type: 'text', text }`。用户把一段 JSON 粘贴到搜索框，就会看到「格式化 JSON」并带着这段文本打开。

## files

- **类型**：`{ type: 'files'; fileType?: 'file' | 'directory'; extensions?: string[]; match?: string; minLength?: number; maxLength?: number; label?: string }`
- **需要 capability**：`fs.read`

用户把文件或文件夹拖进启动器，或粘贴文件时触发。

| 字段 | 说明 |
| --- | --- |
| `fileType` | `file` 或 `directory`；不填则都匹配 |
| `extensions` | 扩展名列表（不带点也可以）；目录不匹配带扩展名的规则 |
| `match` | 对完整路径的正则 |
| `minLength` / `maxLength` | 文件数量范围 |
| `label` | 结果行文字 |

`context.trigger` 为 `{ type: 'files', files: [{ path, name, type, isDirectory? }] }`。读取文件内容按声明的 `fs.read` 目录执行。

## image

- **类型**：`{ type: 'image'; label?: string }`
- **需要 capability**：无

用户把图片文件拖进启动器，或剪贴板里是图片时触发。`context.trigger` 为 `{ type: 'image', image: { url?, path?, type? } }`：拖入文件时带 `path` 与 MIME 类型；剪贴板图片带 `url`（可直接给 `fetch` 或 `Image`）。

## window

- **类型**：`{ type: 'window'; match: { applications: string[]; title?: string }; label?: string }`
- **需要 capability**：`selection`（macOS 首期）

前台应用（以及可选的窗口标题）匹配时触发。

| 字段 | 说明 |
| --- | --- |
| `match.applications` | 应用名数组，必填 |
| `match.title` | 窗口标题正则（可选） |

`context.trigger` 为 `{ type: 'window', window: { application, title } }`；窗口标题拿不到时只按应用名匹配。

## 读取触发上下文

```tsx
import { commandContext } from 'knock-sdk'

const context = commandContext()
const trigger = context.trigger

if (trigger?.type === 'files') {
  // trigger.files
} else if (trigger?.type === 'text') {
  // trigger.text
}
```

`TriggerPayload` 的三种形状：

```ts
type TriggerPayload =
  | { type: 'text'; text: string }
  | { type: 'files'; files: { path?: string; name: string; type?: string; isDirectory?: boolean }[] }
  | { type: 'image'; image: { url?: string; path?: string; type?: string } }
```

## 匹配规则

- 搜索时同时考虑命令标题、关键词、触发器与插件；匹配得分高的排前面。
- 文本/文件/图片/窗口触发器命中时，结果分组为「文本触发」「文件触发」「图片触发」「窗口触发」；同一命令的多种触发只显示一次。
- 启动器打开时读取剪贴板里的文件列表；没有输入且剪贴板里有文件时显示「复制路径」与文件触发项。
- 从触发器运行命令时不走参数表单，参数用默认值；需要用户输入时在插件界面里做（用 `knock-sdk/ui` 的 `Input`）。
- 运行中主动读取上下文（剪贴板文件、选中文本、前台应用等）见 [系统与上下文](/api/system)。
