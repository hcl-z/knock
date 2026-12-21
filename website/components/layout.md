# 布局与内容

从 `knock-sdk/ui` 导入：`View`、`Text`、`Image`、`Scroll`、`List`。

```tsx
import { View, Text, Image, Scroll, List } from 'knock-sdk/ui'
```

## View

- **底层**：`View`
- **默认样式**：无
- **props**：与布局容器一致，常用 `style`（flex、padding、gap、背景、圆角、边框）、`onPress`、`onFileDrop` 等

```tsx
<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
  <Text>标题</Text>
</View>
```

## Text

- **底层**：`Text`
- **默认样式**：`color: theme.colors.text`、`fontSize: 14`
- **常用 props**：`style`、`numberOfLines`、`textOverflow`、`selectable`、`onPress`

```tsx
<Text style={{ fontSize: 13, fontWeight: 600 }}>标题</Text>
<Text style={{ color: theme.colors.dim, numberOfLines: 1, textOverflow: 'ellipsis' }}>很长的副标题…</Text>
```

## Image

- **底层**：`Image`
- **默认样式**：无
- **props**：`src`（静态 import 的图片资源、URL 或 data URL）、`style`（`width`、`height`、`objectFit`、`tintColor`、`borderRadius`）、`placeholder`、`onError` 等

```tsx
import logo from '../assets/logo.png'

<Image src={logo} style={{ width: 48, height: 48, borderRadius: 8 }} />
```

静态资源的引入与打包见 [静态资源](/components/assets)。

## Scroll

- **底层**：`Scroll`
- **默认样式**：`flex: 1`
- **props**：`style`、`horizontal`、`scrollbar` 等

```tsx
<Scroll style={{ flex: 1 }}>
  <View style={{ padding: 18 }}>...</View>
</Scroll>
```

## List

- **底层**：`List`（虚拟化、回收单元格）
- **默认样式**：`flex: 1`、`estimatedItemSize: 56`
- **props**：

| prop | 类型 | 说明 |
| --- | --- | --- |
| `each` | `readonly T[]` | 数据列表 |
| `keyExtractor` | `(item: T) => string` | 行 key，用于复用单元格 |
| `children` | `(item: () => T, index: () => number) => JSX` | 行渲染；参数是访问器 |
| `estimatedItemSize` | number | 行高估计 |
| `contentStyle` | style | 内容区内边距等 |
| `ref` | `ListRef` | 提供 `scrollToIndex({ index, animated?, viewPosition? })` 等方法 |
| `empty` / `header` / `footer` | JSX | 空状态、头、尾 |

```tsx
let listRef: ListRef | null = null

<List
  ref={(node) => { listRef = node }}
  each={filtered()}
  keyExtractor={(item) => item.id}
  estimatedItemSize={56}
  contentStyle={{ paddingHorizontal: 8, paddingVertical: 6 }}
>
  {(item, index) => (
    <View
      onPress={() => selected.set(index())}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 10,
        backgroundColor: selected() === index() ? '#e8f1ff' : 'transparent',
      }}
    >
      <Text style={{ fontSize: 14, numberOfLines: 1 }}>{item().title}</Text>
    </View>
  )}
</List>
```

- 选中项用 `signal` 保存，行背景读 `selected() === index()`。
- 键盘移动选中项时调用 `listRef?.scrollToIndex({ index, animated: true, viewPosition: 0.4 })`。
- 行内再放可点击按钮（复制、删除等）时，内层 `onPress` 不会触发外层行的 `onPress`。
- 长列表用 `List`，不要用 `View` 直接渲染几百行。
