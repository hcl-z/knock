# 快速开始

这一页用 CLI 在几分钟内写出并运行第一个插件：`knock init` 创建项目，`knock dev` 本地热更新调试，`knock build` 打包安装。

## 准备工作

- 安装 Knock 启动器（用于运行和调试插件）。
- 安装 Node.js 24+。
- 安装 CLI：

  ```bash
  npm install -g knock-plugin-cli
  ```

## 创建项目

```bash
knock init hello --id com.example.hello --title "Hello"
cd hello
```

`init` 从内置模板生成一个独立项目，并自动把 SDK 加进 `nsh.json` 依赖：

```text
hello/
  plugin.json        清单
  nsh.json           依赖：knock-sdk
  nsh.lock
  tsconfig.json
  README.md
  src/
    index.tsx        view 命令入口
    run.ts           no-view 命令入口
    logo.svg         静态资源示例
```

选项和生成的模板细节见 [CLI knock](/guide/cli)。

## 写清单

`plugin.json` 告诉启动器这个插件有什么、怎么被搜到。最小示例：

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
      "subtitle": "打个招呼",
      "description": "在启动器里输入 hello 打开",
      "mode": "view",
      "entry": "src/index.tsx",
      "keywords": ["hello", "你好"]
    }
  ],
  "capabilities": {}
}
```

字段含义见 [插件清单](/config/plugin-json)。`id` 用反向域名，装好之后不再改；`version` 用 SemVer，每次发布递增 `version` 或 `build`。

## 写入口

view 命令的入口是一个普通 TSX 文件：定义组件、用 `mount` 挂载。组件从 `knock-sdk/ui` 引入，上下文与宿主 API 从 `knock-sdk` 引入：

```tsx
import { commandContext, mount } from 'knock-sdk'
import { Text, View } from 'knock-sdk/ui'

const context = commandContext()

function Hello() {
  return (
    <View style={{ flex: 1, padding: 18, gap: 8 }}>
      <Text style={{ fontSize: 16, fontWeight: 600 }}>Hello</Text>
      <Text style={{ fontSize: 14, color: '#6e6e73' }}>
        {context.arguments.name ? `你好，${context.arguments.name}` : '在启动器里输入 hello 就能打开我。'}
      </Text>
    </View>
  )
}

mount(Hello)
```

- `View`、`Text`、`List`、`Input`、`Button`、`Select`、`Switch`、`DatePicker`、`Markdown` 等组件从 `knock-sdk/ui` 取；组件的 props 与用法见 [UI 组件 knock-sdk/ui](/components/)。
- `commandContext()` 与 `mount`、`signal`、`keymap`、宿主 API 从 `knock-sdk` 取（见 [SDK 总览](/api/)）。
- 组件体只运行一次，动态数据用 `signal` 并在 JSX 里读取。

## 本地热更新

日常开发直接运行：

```bash
knock dev
```

Knock 会自动发现开发中的插件；打开命令后修改 `src/` 保存，视图自动刷新，构建错误和 `console.log` 显示在终端。详见 [本地开发与热更新](/guide/dev)。

## 构建

在项目根目录运行：

```bash
knock build
```

输出：

```text
dist/com.example.hello.zip   12.3 KB   sha256: 9f2c…
```

zip 里是 `plugin.json` 和 `bundles/*.js`（每个命令入口一个单文件 bundle，SDK 与依赖已打包进去）。

## 安装到 Knock

在 Knock 的「设置 → 插件」里：

- 点 **从 zip 安装…**，选择 `dist/com.example.hello.zip`；
- 打开启动器，输入 `hello` 或 `你好`，回车运行；
- 改完代码重新 `knock build`，再安装新的 zip，或在设置里点 **重载插件**。

也可以直接安装解包后的目录（里面是 `plugin.json` 和 `bundles/`，不是源码目录）。

## 调试建议

- 开发时用 `knock dev`，插件里的 `console.log` 与运行时错误会直接显示在终端；安装后的插件日志写到 Knock 的运行日志。
- 命令视图打不开时，先看「设置 → 插件」里有没有加载问题提示，再检查 `entry` 是否和 `src/` 里的文件名一致、清单是否校验通过。
- 权限相关的问题看 [能力与权限](/config/capabilities)：宿主 API 抛出的 `PluginError` 会带上 `capability-denied` 等错误码。

## 下一步

- 界面组件与常用写法：[UI 组件 knock-sdk/ui](/components/)
- 热更新开发与调试：[本地开发与热更新](/guide/dev)
- 加偏好设置和参数：[插件清单](/config/fields)
- 用触发器和上下文（选中文本、文件、剪贴板）：[触发器与上下文](/config/triggers)
- 用宿主 API 复制、粘贴、打开、通知：[宿主 API](/api/host)
- 在界面里引用图片等静态资源：[静态资源 assets](/components/assets)
- 发布到插件市场：[构建与发布](/guide/publish)
