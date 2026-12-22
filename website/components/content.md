# 内容与弹层

从 `knock-sdk/ui` 导入：`Markdown`、`AlertDialog`、`WebView`，以及插件内常见的浮层写法。

```tsx
import { AlertDialog, Markdown, Text, View } from 'knock-sdk/ui'
```

## Markdown

- **底层**：`TextView`（Markdown 渲染）
- **props**：

| prop | 类型 | 说明 |
| --- | --- | --- |
| `source` | string | Markdown 文本（标题、列表、代码块、链接、图片） |
| `style` | style | 容器样式 |

```tsx
<Markdown source={detail().markdown} />
```

## WebView

- **底层**：`nsh` 的 `WebView`（再导出）
- **需要 capability**：`webview`（`{ hosts?: string[]; input?: boolean }`）
- **说明**：在插件视图里显示网页；`src` 加载 URL，`html` 显示内联 HTML；`ref` 提供 `reload`、`goBack`、`goForward`、`stopLoading`、`evaluate`、`sendInput`、`postMessage`、`load`
- **props**：`src`、`html`、`baseUrl`、`incognito`、`scrollable`、`javaScriptEnabled`、`injectJavaScript`、`onLoad`、`onError`、`onMessage` 等

```tsx
import { WebView } from 'knock-sdk/ui'

<WebView src="https://example.com" style={{ flex: 1 }} />
```

`webview.hosts` 控制可访问的域名；需要模拟网页内输入时在能力里开启 `input: true` 并使用 `ref.sendInput(...)`。不支持 WebView 的平台会在 `onError` 中返回 `unsupported`。

## AlertDialog

- **底层**：系统确认框模块（再导出）
- **说明**：一般直接用宿主 API `confirm()` 更省事（见 [反馈与窗口](/api/host#confirm)）；需要自定义按钮或输入框时用 `AlertDialog.show(options)`，返回 `{ action, value }`

## 轻提示浮层

全局提示用宿主 API `showToast`；插件内轻量提示用 `signal` + 绝对定位浮层：

```tsx
import { signal } from 'knock-sdk'
import { Text, View } from 'knock-sdk/ui'

const flash = signal('')

function notify(text: string) {
  flash.set(text)
  setTimeout(() => flash.set(''), 1600)
}

function Page() {
  return (
    <View style={{ flex: 1, position: 'relative' }}>
      {/* 内容 */}
      {flash() ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 56, alignItems: 'center', pointerEvents: 'none' }}>
          <View style={{ backgroundColor: '#1d1d1f', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 7 }}>
            <Text style={{ fontSize: 12, color: '#ffffff' }}>{flash()}</Text>
          </View>
        </View>
      ) : null}
    </View>
  )
}
```

## 确认框

危险操作前先确认：

```ts
import { confirm } from 'knock-sdk'

if (await confirm({ title: '清空历史？', message: '这个操作无法撤销。', destructive: true, confirmLabel: '清空' })) {
  await clearAll()
}
```

## 空状态

列表为空时渲染一个居中的提示区：

```tsx
<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
  <Text style={{ fontSize: 14, color: '#6e6e73' }}>还没有记录</Text>
  <Text style={{ fontSize: 12, color: '#9a9aa0' }}>复制文本后会自动出现在这里</Text>
</View>
```

## 自定义浮层

需要对话框式交互时用绝对定位铺满容器，背景半透明：

```tsx
<View
  style={{
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
  }}
>
  <View style={{ width: 380, backgroundColor: '#ffffff', borderRadius: 14, padding: 20, gap: 12 }}>
    <Text style={{ fontSize: 15, fontWeight: 600 }}>标题</Text>
    <Text style={{ fontSize: 13, color: '#6e6e73' }}>说明文字</Text>
  </View>
</View>
```
