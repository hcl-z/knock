# 触发器配置

命令的 `trigger` 描述它接收哪种**上下文输入**：搜索框里的文本、拖入或粘贴的文件、图片、当前窗口。命中后启动器把这条命令显示在对应分组里，运行时通过 `commandContext().input` 拿到输入值。

- 一条命令的 `trigger` 可以是一个对象，也可以是触发器数组（至少一项）。同类型的多个触发器按顺序匹配，命中第一个即止；一条命令每次只显示一条触发结果。
- 同一套逻辑要服务多种上下文时，可以把多个触发器写在一个命令里（例如同时接受图片文件和粘贴的图片），也可以声明多条命令共用同一个 `entry`。
- `keywords` 只负责搜索匹配，和触发器无关：搜关键词走普通命令结果，上下文输入走 `trigger`。

```json
{
  "commands": [
    {
      "name": "format",
      "title": "格式化 JSON",
      "mode": "view",
      "entry": "src/Format.tsx",
      "keywords": ["json", "格式化"],
      "trigger": {
        "type": "text",
        "match": { "pattern": "^\\s*[\\[{]", "minLength": 2 }
      }
    },
    {
      "name": "format-file",
      "title": "格式化 JSON 文件",
      "mode": "view",
      "entry": "src/Format.tsx",
      "trigger": {
        "type": "files",
        "extensions": ["json"]
      }
    }
  ]
}
```

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `type` | string | `text` / `files` / `image` / `window` |
| `label` | string | 结果行显示的文字（可选）；缺省用命令的 `title` |

## text

- **类型**：`{ type: 'text'; match?: TextMatch; label?: string }`
- **需要 capability**：无
- **输入**：`string`

对搜索框里的文本做正则或长度匹配。

| 字段 | 说明 |
| --- | --- |
| `match.pattern` | 正则；省略时不看内容 |
| `match.minLength` / `match.maxLength` | 文本长度范围 |

用户把一段 JSON 粘贴到搜索框，就会看到「格式化 JSON」并带着这段文本打开；启动器打开时不粘贴则不会自动触发。

## files

- **类型**：`{ type: 'files'; fileType?: 'file' | 'directory'; extensions?: string[]; match?: string; minLength?: number; maxLength?: number; label?: string }`
- **需要 capability**：`fs.read`
- **输入**：`TriggerFile[]`

用户把文件或文件夹拖进启动器，或粘贴文件时触发。

| 字段 | 说明 |
| --- | --- |
| `fileType` | `file` 或 `directory`；不填则都匹配 |
| `extensions` | 扩展名列表（不带点也可以）；目录不匹配带扩展名的规则 |
| `exclude` | 排除的扩展名列表（不带点也可以） |
| `match` | 对完整路径的正则 |
| `minLength` / `maxLength` | 文件数量范围 |

读取文件内容按声明的 `fs.read` 目录执行。

## image

- **类型**：`{ type: 'image'; label?: string }`
- **需要 capability**：无
- **输入**：`ImageInput`

用户把图片文件拖进启动器，或粘贴图片时触发；启动器打开时不会自动读取剪贴板图片。

| 字段 | 说明 |
| --- | --- |
| `url` | 粘贴图片的 data URL（可选） |
| `path` | 拖入图片文件时的本地路径（可选） |
| `type` | MIME 类型（可选） |

## window

- **类型**：`{ type: 'window'; match: { applications: string[]; title?: string }; label?: string }`
- **需要 capability**：`selection`（macOS 首期）
- **输入**：`WindowInput`

前台应用（以及可选的窗口标题）匹配时触发。

| 字段 | 说明 |
| --- | --- |
| `match.applications` | 应用名数组，必填 |
| `match.title` | 窗口标题正则（可选） |

窗口标题拿不到时只按应用名匹配。

## 读取输入

`context.input` 的类型由命中的触发器决定。命令只有一个 `trigger` 时入口直接用泛型收窄：

```ts
import { commandContext } from 'knock-sdk'

// text 触发器
const text = commandContext<string>().input ?? ''

// files 触发器
const files = commandContext<TriggerFile[]>().input ?? []

// image 触发器
const image = commandContext<ImageInput>().input

// window 触发器
const window = commandContext<WindowInput>().input
```

命令有多个不同类型的触发器时（例如 `files` + `image`），`input` 是它们的联合类型，在入口里按输入的实际形状区分：

```ts
import { commandContext } from 'knock-sdk'

const input = commandContext().input
if (Array.isArray(input)) {
  // files 触发器：TriggerFile[]
} else if (input && typeof input === 'object') {
  if ('url' in input) {
    // image 触发器：粘贴图片的 ImageInput（data URL）
  } else if ('path' in input) {
    // image 触发器：拖入图片文件的 ImageInput
  }
}
```

输入类型：

```ts
type TriggerFile = {
  path?: string
  name: string
  type?: string
  isDirectory?: boolean
}

type ImageInput = {
  url?: string
  path?: string
  type?: string
}

type WindowInput = {
  application: string
  title: string
}

type PluginInput = string | TriggerFile[] | ImageInput | WindowInput | null
```

`commandContext()` 不带泛型时 `input` 是 `PluginInput`；普通搜索、关键词或 `launchCommand` 启动（没有上下文触发）时 `input` 为 `null`。

## 多个上下文

同一套界面或逻辑要服务多种上下文时，可以把多个触发器写在一个命令的 `trigger` 数组里：

```json
{
  "commands": [
    {
      "name": "compress",
      "title": "压缩图片",
      "mode": "view",
      "entry": "src/TinyPng.tsx",
      "keywords": ["tinypng", "压缩图片"],
      "trigger": [
        { "type": "files", "extensions": ["png", "jpg", "jpeg", "webp"] },
        { "type": "image" }
      ]
    }
  ]
}
```

也可以拆成多条命令共用同一个 `entry`，各自有不同的标题、关键词和标签：

```json
{
  "commands": [
    {
      "name": "compress",
      "title": "压缩图片",
      "mode": "view",
      "entry": "src/TinyPng.tsx",
      "keywords": ["tinypng", "压缩图片"],
      "trigger": { "type": "files", "extensions": ["png", "jpg", "jpeg", "webp"] }
    },
    {
      "name": "compress-pasted",
      "title": "压缩剪贴板图片",
      "mode": "view",
      "entry": "src/TinyPng.tsx",
      "trigger": { "type": "image" }
    }
  ]
}
```

共用入口时按输入的实际形状读取（例如 `Array.isArray(input)` 判断文件列表对象，或分别处理 `ImageInput`）。

## 匹配规则

- 搜索时同时考虑命令标题、关键词、触发器与插件；匹配得分高的排前面。
- 触发器命中时按来源分组：文本触发、文件触发、图片触发、窗口触发；结果行显示命中触发器的 `label ?? 命令 title`。
- 同一条命令每次只出现在一个触发分组里，在同一个分组里也只显示一行；同一类型有多个触发器时取第一个命中的。
- 启动器打开时默认不读取剪贴板内容，也不触发剪贴板/图片/文件触发器；用户粘贴文件后显示「剪贴板文件」分组（复制路径与文件触发项），粘贴图片后显示图片触发结果，粘贴或输入文本后匹配文本触发器，触发结果排在普通命令和 App 前面。粘贴或拖入的上下文会显示在输入框左侧：图片是缩略图，文件是类型图标 + 首个文件名 + 数量，文本是带单行预览和字符数的文本 chip，均可点 × 移除。
- 从触发器运行命令时不走参数表单，参数用默认值；需要用户输入时在插件界面里做（用 `knock-sdk/ui` 的 `Input`）。
- 运行中主动读取上下文（剪贴板文件、选中文本、前台应用等）见 [系统与上下文](/api/system)。
