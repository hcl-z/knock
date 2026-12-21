# 参数与偏好

`arguments`（命令参数）和 `preferences`（偏好设置）用同一种字段定义 `Field`。

```json
{
  "preferences": [
    {
      "name": "outputDir",
      "title": "输出目录",
      "type": "directory",
      "default": "~/Downloads",
      "description": "结果保存到这里"
    },
    {
      "name": "indent",
      "title": "缩进空格数",
      "type": "dropdown",
      "data": [
        { "title": "2 空格", "value": "2" },
        { "title": "4 空格", "value": "4" }
      ],
      "default": "2"
    }
  ]
}
```

## 字段定义

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `name` | string | 是 | 取值用的 key，同作用域内唯一 |
| `title` | string | 是 | 显示标签 |
| `type` | string | 是 | `text` / `password` / `dropdown` / `checkbox` / `file` / `directory` / `appPicker` |
| `required` | boolean | 否 | 必填（仅参数） |
| `placeholder` | string | 否 | 输入占位提示 |
| `default` | string \| boolean | 否 | 默认值 |
| `data` | `{ title, value }[]` | 否 | `dropdown` 的选项（必填） |
| `description` | string | 否 | 字段说明（仅偏好） |

## 字段类型

### text

单行文本输入，值为 `string`。

### password

密码输入（遮蔽）。偏好里的 `password` 存入安全存储（系统钥匙串），不进入普通偏好文件；运行时仍通过 `context.preferences` 拿到明文值。

### dropdown

下拉选择，需要 `data`：

```json
{
  "name": "indent",
  "title": "缩进空格数",
  "type": "dropdown",
  "data": [
    { "title": "2 空格", "value": "2" },
    { "title": "4 空格", "value": "4" }
  ],
  "default": "2"
}
```

### checkbox

勾选，值为 `boolean`；默认值用 `default: true/false`。

### file / directory

文件路径或目录路径。宿主表单里除了手填路径，也提供选择按钮（`picker` 能力）。

### appPicker

从已安装的 App 列表中选择，值为 App 路径。需要 `apps` 能力。

## 参数 arguments

- 命令带参数时，回车先进入参数表单；提交后以 `context.arguments` 传给插件。
- 参数在触发运行时使用默认值，不走表单。
- 在入口里用 `getArguments<T>()` 或 `commandContext().arguments` 读取，见 [上下文](/api/context)。

## 偏好 preferences

- 写在插件顶层 `preferences` 或命令的 `preferences` 里；命令级同名项覆盖插件级。
- 在 Knock「设置 → 插件」里按插件与命令分组编辑；保存后立即写回。
- 运行时以合并后的 `context.preferences` 传入；用 `getPreferenceValues<T>()` 读取。
- 声明了 `storage` 等能力后，偏好的持久化由宿主管理，不需要插件自己保存。
