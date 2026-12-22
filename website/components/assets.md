# 静态资源

在 TSX 里直接 import 图片、字体、音视频或任意文件，`knock build` 会把这些资源打进插件包，Knock 运行时通过 `asset:/…` 地址加载。

- 静态资源是**代码里写死的引用**；用户选择或运行中生成的文件见 [动态文件](#动态文件)。
- 加载静态资源**不需要 capability**。
- 资源必须放在**入口文件所在目录或其子目录**里（不允许 `../` 越出入口目录）。多入口插件把入口都放在 `src/` 下，就可以共享 `src/assets/`。

## 速查表

| 资源类型 | import 写法 | 默认导出 | 用途 |
| --- | --- | --- | --- |
| 图片：png / jpg / jpeg / gif / webp / heic / svg | `import logo from './assets/logo.png'` | `ImageAsset`：`{ url, size }` | 直接作为 `Image` 的 `src` |
| 任意文件 | `import url from './assets/data.json?url'` | `asset:/…` 字符串 | `fetch`、接 URL 的组件或 API |
| 字体：ttf / otf / woff / woff2 | `import font from './assets/Mono.ttf'` | 字体族名 `string` | 作为 `fontFamily` 传给 `Text` |
| 音频：wav / m4a / aac / mp3 | `import url from './assets/chime.mp3'` | `asset:/…` 字符串 | 播放器或音频 API |
| 视频：mp4 / mov / m4v / webm | `import url from './assets/demo.mp4'` | `asset:/…` 字符串 | 视频组件或视频 API |

## 图片

```tsx
import { Image, Text, View, mount } from 'knock-sdk/ui'
import logo from './assets/logo.png'
import icon from './assets/icon.svg'

function About() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 18 }}>
      <Image src={logo} style={{ width: 48, height: 48 }} />
      <Image src={icon} style={{ width: 24, height: 24 }} />
      <Text>关于</Text>
    </View>
  )
}

mount(About)
```

- 默认导出是 `ImageAsset`：`{ url: "asset:/assets/logo.png", size: { width, height } }`，直接给 `Image` 的 `src`；也可以读取 `logo.url` 当作 URL 用。
- 支持 `png`、`jpg`、`jpeg`、`gif`、`webp`、`heic`、`svg`。
- 栅格图支持密度变体：放 `logo@2x.png`、`logo@3x.png` 等文件，只 import `./assets/logo.png` 时会一起打包并按屏幕密度选择；也可以单独 import 带后缀的文件。
- SVG 按 `width`/`height` 或 `viewBox` 确定尺寸。
- `Image` 的其它 props 见 [布局与内容](/components/layout#image)。

## 任意文件

文件以 `?url` 结尾时，导出该资源的 `asset:/…` 字符串：

```ts
import dataUrl from './assets/data.json?url'

const response = await fetch(dataUrl)
const json = await response.json()
```

适用于 JSON、文本、压缩包等任何文件；结果可以传给 `fetch`、`Video`、音频播放器等接收 URL 的地方。

## 字体

```tsx
import { Text } from 'knock-sdk/ui'
import fontFamily from './assets/Mono.ttf'

<Text style={{ fontFamily, fontSize: 13 }}>代码示例</Text>
```

支持 `ttf`、`otf`、`woff`、`woff2`；import 的默认导出是字体族名，字体在第一帧前注册好。

## 音频与视频

```ts
import chime from './assets/chime.mp3'
import clip from './assets/demo.mp4'
```

- 音频支持 `wav`、`m4a`、`aac`、`mp3`；视频支持 `mp4`、`mov`、`m4v`、`webm`。
- 默认导出 `asset:/…` URL 字符串，交给运行时对应的音频/视频能力使用。

## 打包结构

`knock build` 对每个入口单独构建，并把每个入口的资源放到**独立的命名空间**下，避免不同入口的同名资源互相覆盖：

```text
plugin.json
bundles/hello.js
bundles/widget-status.js
bundles/resources.js
assets/hello/assets/logo.png
assets/widget-status/…
assets/resources/…
```

`entryKey` 规则：

| 入口 | entryKey |
| --- | --- |
| 命令 | 命令名（`commands[].name`） |
| 小组件 | `widget-<name>` |
| 资源提供器 | `resources` |

- 资源路径相对入口所在目录（例如入口 `src/index.tsx` import `./assets/logo.png` → 入口资源路径 `assets/logo.png`）。
- 资源文件计入插件包上限：zip 最多 2000 个条目、解压后 32MB。
- 模块类型声明（`*.png`、`*?url`、`*.ttf` 等）由工具自动生成，类型检查直接识别，无需额外配置。

## 运行时解析

Knock 在加载插件视图前为它设置资源根目录（`asset:` 基址）：

- **已安装插件**：插件版本目录下的 `assets/<entryKey>/`，`asset:/assets/logo.png` 解析到该目录里的文件。
- **开发插件（`knock dev`）**：`http://127.0.0.1:<port>/r/<revision>/assets/<entryKey>/`；改图保存后 revision 递增，视图重新加载并拿到新图。

图片和其它媒体可用的地址来源：

| 来源 | 写法 | 需要 capability |
| --- | --- | --- |
| 静态资源 | `import logo from './logo.png'` → `asset:/…` | 不需要 |
| 内联数据 | `data:` / `blob:` URL（如 `readImage()` 返回的 `url`） | 不需要 |
| 网络地址 | `https://…` | `network` 的 `hosts` 覆盖该域名 |
| 本地文件 | `file:` URL 或绝对路径 | `fs.read` 覆盖该路径 |

## 动态文件

用户选择的文件或运行中生成的文件不是静态资源，不要放进 `assets/`：

- 写入 `${dataDir}`（`storage` 能力自动放行，或用 `fs.write` 声明）；
- 显示预览时读成 data URL（小图推荐，现有插件都这么做）：

  ```ts
  import { readFile } from 'fs/promises'
  import { Buffer } from 'buffer'

  const bytes = await readFile(path)
  const dataUrl = `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`
  ```

- 或者直接用 `file:` 路径给 `Image`（需要 `fs.read` 覆盖该目录）。

## 开发与调试

- `knock dev` 监听源码与资源文件；改图保存后自动重建并刷新视图。
- 开发服务提供 `GET /assets/<entryKey>/<path>` 给 Knock 加载资源，地址带 revision，不会命中旧图缓存。
- 资源加载失败时检查：
  - 资源是否在入口文件所在目录内（不能 `../` 越出）；
  - import 路径的大小写与实际文件是否一致；
  - 构建产物的 `assets/<entryKey>/` 下是否有该文件；
  - 本地 `file:` 路径是否在 `fs.read` 声明的目录内。

## 图标

暂不向插件提供内置图标集。需要图标时可以用：

- emoji 或文字；
- 自带的 SVG / PNG 图标文件，静态 import 后用 `Image` 显示（例如 `import copyIcon from './assets/copy.svg'`）；
- 网络图标 URL（需要 `network` 能力）。

插件列表、插件管理和插件市场里显示的图标来自 `plugin.json` 的 `icon` 字段，除了 emoji 或文字，也可以写：

- 插件包内图片资源的相对路径，如 `assets/<entryKey>/<相对入口目录的路径>`（对应 `knock build` 产出的 `assets/` 文件）；
- `data:` 图片或 `http(s)` 图片地址。

图片图标在结果列表里显示为 28×28 的圆角图标；路径读不到时退回首字母占位。
