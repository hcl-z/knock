# 插件清单

`plugin.json` 是插件的唯一清单：启动器靠它索引命令、匹配搜索、渲染参数表单和设置页，并按它声明的能力授予运行时权限。

```json
{
  "schema": 1,
  "id": "com.example.hello",
  "name": "hello",
  "title": "Hello",
  "description": "一个最小的 Knock 插件",
  "author": "Your Name",
  "version": "1.0.0",
  "build": 1,
  "icon": "👋",
  "categories": ["Utilities"],
  "keywords": ["hello", "你好"],
  "runtime": { "nsh": ">=0.10.0 <0.11.0" },
  "commands": [
    {
      "name": "hello",
      "title": "Hello",
      "mode": "view",
      "entry": "src/index.tsx",
      "keywords": ["hello", "你好"]
    }
  ],
  "capabilities": {}
}
```

## schema

- **类型**：`1`
- **必填**：是

清单格式版本，固定写 `1`。

## id

- **类型**：`string`
- **必填**：是

插件唯一标识，反向域名格式：小写字母、数字、`.` 和 `-`，如 `com.example.hello`。安装后不要修改（数据目录、存储、偏好都按 id 隔离）。

## name

- **类型**：`string`
- **必填**：是

英文名，1–80 字符，参与插件搜索。

## title

- **类型**：`string`
- **必填**：是

显示名，1–120 字符。

## description

- **类型**：`string`
- **必填**：是

一句话描述，1–500 字符。

## author

- **类型**：`string`
- **必填**：是

作者名，1–120 字符。

## version

- **类型**：`string`
- **必填**：是

语义化版本，如 `1.0.0`。改了代码重新发布时递增 `version` 或 `build`。

## build

- **类型**：`number`
- **必填**：是

正整数。同一版本内重新发布时递增。

## icon

- **类型**：`string`
- **必填**：是

插件图标：emoji、`lucide:name`，或包内图片路径（不能以 `/` 开头或包含 `..`）。

## categories

- **类型**：`string[]`
- **必填**：是

分类，至少一个，如 `Utilities`、`Developer Tools`。

## keywords

- **类型**：`string[]`
- **必填**：否

插件级搜索关键词。

## runtime.nsh

- **类型**：`string`
- **必填**：是

兼容的 Knock 运行时版本范围，如 `>=0.10.0 <0.11.0`。

## commands

- **类型**：`Command[]`
- **必填**：是（至少一个）

命令列表。每条命令的字段见 [命令配置](/config/commands)。

## preferences

- **类型**：`Field[]`
- **必填**：否

插件级偏好，对全部命令生效；在「设置 → 插件」里渲染。字段定义见 [参数与偏好](/config/fields)。

## widgets

- **类型**：`Widget[]`
- **必填**：否

桌面小组件。字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `name` | string | 小组件名，小写字母、数字、`-`，唯一 |
| `title` | string | 显示标题 |
| `entry` | string | 入口文件，按 widget 模式运行 |
| `sizes` | string[] | 支持尺寸：`small`、`medium`、`large` |
| `refresh` | string | 刷新间隔（`30s`、`1m`、`1h`…），最短 1 分钟 |

```json
{
  "widgets": [
    {
      "name": "json-status",
      "title": "JSON 工具",
      "entry": "src/Widget.tsx",
      "sizes": ["small", "medium"],
      "refresh": "1m"
    }
  ]
}
```

## tools

- **类型**：`Record<string, Tool>`
- **必填**：否

暴露给 AI Agent 的工具，需要 `capabilities.tools: true`。每个工具必须有**同名的 `no-view` 命令**作为实现。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `description` | string | 工具说明 |
| `inputSchema` | object | 顶层必须是 `object` 的 JSON Schema |
| `outputSchema` | object | 可选，任意 JSON Schema 类型 |

```json
{
  "tools": {
    "format-clipboard": {
      "description": "格式化剪贴板里的 JSON 并写回",
      "inputSchema": { "type": "object", "properties": {} },
      "outputSchema": { "type": "string" }
    }
  }
}
```

## resources

- **类型**：`{ entry: string }`
- **必填**：否

`plugin://<插件id>/<path>` 只读资源提供器入口，需要 `capabilities.resources: true`。

## mcp

- **类型**：`McpServer[]`
- **必填**：否

声明的 MCP 服务器，需要 `capabilities.mcp: true`（高风险）。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `name` | string | 服务器名，小写字母、数字、`-`，唯一 |
| `transport` | `'stdio' \| 'http'` | 传输方式 |
| `command` / `args` | string / string[] | `stdio` 服务器的命令与参数（`command` 不含 shell 元字符） |
| `url` | string | `http` 服务器的 `http(s)://` 地址 |
| `env` | Record<string, string> | 环境变量映射 |

## skills

- **类型**：`Skill[]`
- **必填**：否

提供给 AI Agent 的 Skill 文档，需要 `capabilities.skills: true`。字段：`name`、`title?`、`entry`、`version?`。

## capabilities

- **类型**：`Record<string, unknown>`
- **必填**：是（没有就写 `{}`）

申请的运行时权限，见 [能力与权限](/config/capabilities)。

## 校验约束

- `id` 必须形如 `com.example.hello`；命令名、小组件名等使用小写短横线命名。
- 所有 `entry` 路径必须是相对路径，不能以 `/` 开头、包含 `\` 或 `..`。
- `runtime.nsh` 必填；版本不满足时插件不运行。
- `tools` 的每一项必须有同名 `no-view` 命令；`mcp`、`skills`、`resources` 声明必须带对应 capability。
- 清单校验失败时插件不会加载，问题会显示在设置页与启动日志里。
