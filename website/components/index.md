# 组件与主题

`knock-sdk/ui` 把 Knock 可用的界面组件包一层再分发给插件：组件名与底层保持一致，补上宿主风格的默认样式和统一的主题 token。插件只从 `knock-sdk/ui` 取组件，不直接依赖底层运行时组件。

```tsx
import { View, Text, List, Input, Button, Image } from 'knock-sdk/ui'
import { signal, mount, keymap, copyText } from 'knock-sdk'
```

## 组件速查

| 组件 | 说明 | 页面 |
| --- | --- | --- |
| `View` | 布局容器（flex、padding、背景、`onPress`、拖放事件） | [布局与内容](/components/layout#view) |
| `Text` | 文本（默认文字色与字号，可覆盖） | [布局与内容](/components/layout#text) |
| `Image` | 图片，`src` 支持静态 import 的资源、URL、data URL | [布局与内容](/components/layout#image) |
| `Scroll` | 滚动容器，默认 `flex: 1` | [布局与内容](/components/layout#scroll) |
| `List` | 虚拟化列表 | [布局与内容](/components/layout#list) |
| `Input` | 输入框（单行/多行、密码遮蔽） | [表单控件](/components/form#input) |
| `TextArea` | 多行输入预设 | [表单控件](/components/form#textarea) |
| `Button` | 按钮（`primary` / `secondary` / `ghost` / `danger`） | [表单控件](/components/form#button) |
| `Checkbox` | 勾选 | [表单控件](/components/form#checkbox) |
| `Switch` | 开关 | [表单控件](/components/form#switch) |
| `Select` | 下拉选择 | [表单控件](/components/form#select) |
| `DatePicker` | 日期/时间选择 | [表单控件](/components/form#datepicker) |
| `ColorPicker` | 取色器容器（含 `ColorArea` / `ColorSlider` / `ColorField` / `ColorSwatch` / `ColorEyeDropper`） | [表单控件](/components/form#colorpicker) |
| `Markdown` | 渲染 Markdown 文本 | [内容与弹层](/components/content#markdown) |
| `AlertDialog` | 系统确认框底层模块 | [内容与弹层](/components/content#alertdialog) |
| `WebView` | 内嵌网页视图 | [内容与弹层](/components/content#webview) |

常用写法（搜索 + 列表、详情页、表单、确认框、快捷键）见 [界面写法](/components/patterns)。

## 响应式约定

组件体**只运行一次**，界面更新靠 JSX 绑定里读取 `signal`：

```tsx
import { signal } from 'knock-sdk'
import { Text, List, View } from 'knock-sdk/ui'

const items = signal(['a', 'b'])

function ListView() {
  // 错误：组件体只运行一次，拿到的是初始快照
  // const list = items()

  return (
    <View>
      {/* 正确：在 JSX 绑定里读 */}
      <Text>{`共 ${items().length} 项`}</Text>
      <List each={items()} keyExtractor={(item) => item}>
        {(item) => <Text>{item()}</Text>}
      </List>
    </View>
  )
}
```

- 列表的 `item` / `index` 是访问器，要在 JSX 里调用：`{item().title}`。
- 事件回调和异步函数里读 signal 不需要特殊处理。

## theme

统一的颜色 token：

```ts
import { theme } from 'knock-sdk/ui'

theme.colors.text      // '#1d1d1f'
theme.colors.dim       // '#6e6e73'
theme.colors.faint     // '#9a9aa0'
theme.colors.accent    // '#3b82f6'
theme.colors.ok        // '#059669'
theme.colors.err       // '#dc2626'
theme.colors.bg        // '#ffffff'
theme.colors.panel     // '#f5f5f7'
theme.colors.row       // '#f2f3f5'
theme.colors.rowActive // '#e8f1ff'
theme.colors.border    // '#e4e4e8'
theme.colors.hairline  // '#e5e5ea'
```

也可以直接传 `style` / `class` 覆盖默认样式；包装层不隐藏底层组件的能力。

## 图标

暂不向插件提供内置图标集。需要图标时：

- 用 emoji 或文字；
- 用自带的 SVG / PNG 文件，静态 import 后用 `Image` 显示（见 [静态资源](/components/assets)）；
- 用网络图片 URL（需要 `network` 能力）。

## 导出类型

`knock-sdk/ui` 同时导出 `ListRef`、`InputRef` 等类型，供 `ref` 回调标注类型。
