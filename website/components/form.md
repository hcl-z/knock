# 表单控件

从 `knock-sdk/ui` 导入：`Input`、`TextArea`、`Button`、`Checkbox`、`Switch`、`Select`、`DatePicker`、`ColorPicker`。

```tsx
import { Input, TextArea, Button, Checkbox, Switch, Select, DatePicker, ColorPicker } from 'knock-sdk/ui'
```

## Input

- **底层**：`Input`
- **默认样式**：统一背景、圆角、内边距、placeholder 与 caret 颜色
- **props**：

| prop | 类型 | 说明 |
| --- | --- | --- |
| `value` | string | 当前值 |
| `onChange` | `(e: { value: string }) => void` | 输入变化 |
| `onSubmit` | `() => void` | 回车提交 |
| `placeholder` | string | 占位提示 |
| `autoFocus` | boolean | 自动聚焦 |
| `masked` | boolean | 密码遮蔽 |
| `multiline` | boolean | 多行输入 |
| `style` | style | 覆盖默认样式（如 `backgroundColor: 'transparent'` 融进背景） |

```tsx
<Input
  autoFocus
  value={query()}
  onChange={({ value }) => { query.set(value); selected.set(0) }}
  onSubmit={() => { const item = current(); if (item) void paste(item.text) }}
  placeholder="搜索…"
  style={{ flex: 1, backgroundColor: 'transparent' }}
/>
```

## TextArea

- **底层**：`Input` 预设（`multiline`）
- **props**：同 `Input`，支持 `style` 控制高度

```tsx
<TextArea
  value={text()}
  onChange={({ value }) => text.set(value)}
  placeholder="粘贴内容…"
  style={{ height: 160 }}
/>
```

## Button

- **底层**：`Button`
- **默认样式**：宿主风格按钮
- **props**：

| prop | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `variant` | `'primary' \| 'secondary' \| 'ghost' \| 'danger'` | `'primary'` | 外观 |
| `size` | `'md' \| 'sm'` | `'md'` | 尺寸 |
| `onPress` | `() => void` | — | 点击 |
| `disabled` | boolean | `false` | 禁用 |
| `children` | string \| JSX | — | 标签文字 |

```tsx
<Button variant="primary" onPress={() => void submit()}>保存</Button>
<Button variant="secondary" onPress={() => void closeView()}>取消</Button>
<Button variant="ghost" size="sm" onPress={() => active.set(null)}>返回</Button>
```

## Checkbox

- **底层**：`Checkbox`
- **props**：`checked`（boolean）、`onChange({ checked })`、`label?`、`disabled?`

```tsx
<Checkbox checked={enabled()} onChange={({ checked }) => enabled.set(checked)} label="启用" />
```

## Switch

- **底层**：`Switch`
- **props**：`checked`、`onChange({ checked })`、`label?`、`disabled?`

```tsx
<Switch checked={autoSync()} onChange={({ checked }) => autoSync.set(checked)} label="自动同步" />
```

## Select

- **底层**：`Select`
- **props**：

| prop | 类型 | 说明 |
| --- | --- | --- |
| `value` | string \| null | 当前值 |
| `onChange` | `(e: { value: string \| null }) => void` | 变化回调 |
| `items` | `{ title: string; value: string }[]` | 选项 |
| `placeholder` | string | 占位提示 |
| `searchable` | boolean | 选项多时可搜索 |

```tsx
<Select
  value={mode()}
  onChange={({ value }) => value && mode.set(value)}
  items={[
    { title: '快速', value: 'fast' },
    { title: '完整', value: 'full' },
  ]}
/>
```

## DatePicker

- **底层**：`DatePicker`
- **props**：`value`、`onChange`、`mode?: 'date' | 'datetime'`

```tsx
<DatePicker value={date()} onChange={({ value }) => date.set(value)} />
```


## ColorPicker

- **底层**：`nsh/base` 的 `ColorPicker`（再导出）
- **说明**：不带固定外观的取色器容器，内部组合 `ColorArea`、`ColorSlider`、`ColorField`、`ColorSwatch`、`ColorEyeDropper` 等部件；`ColorEyeDropper` 可以直接打开系统屏幕取色器
- **props**：`value`、`defaultValue`、`format`、`onChange({ value, formatted })`、`onChangeEnd({ value, formatted })`、`disabled`

```tsx
import { ColorPicker, ColorEyeDropper } from 'knock-sdk/ui'

<ColorPicker value={color()} onChange={({ value }) => color.set(value)}>
  <ColorEyeDropper />
</ColorPicker>
```

需要脚本式取色（不经过组件）时用宿主 API `screenColorPick()`，见 [屏幕与输入](/api/screen#screencolorpick)。
