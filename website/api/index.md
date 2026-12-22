# 接口总览

`knock-sdk` 是 Knock 提供给插件的唯一公共入口：界面组件、宿主 API、命令上下文、存储与上下文读取全部由 SDK 分发。插件不直接 import 底层运行时模块，而是按用途从不同入口引入。

| 入口 | 内容 |
| --- | --- |
| `knock-sdk` | 命令上下文、结果与效果、宿主 API、事件、运行时原语（`signal`、`computed`、`resource`、`effect`、`mount`、`keymap`） |
| `knock-sdk/ui` | 组件封装：`View`、`Text`、`Image`、`Scroll`、`List`、`Input`、`TextArea`、`Button`、`Checkbox`、`Select`、`Switch`、`DatePicker`、`Markdown`、`AlertDialog`；`theme` token |
| `knock-sdk/storage` | `storage`、`PluginCache`、`PluginDatabase`、`secureStorage`、`paths` |

```ts
import { commandContext, ok, fail, report, runNoView, showToast, closeLauncher, signal, mount } from 'knock-sdk'
import { View, Text, List, Input, Button } from 'knock-sdk/ui'
import { storage, paths } from 'knock-sdk/storage'
```

标准模块（`fs/promises`、`path`、`buffer` 等）不属于组件或宿主 API，保持从运行时模块引入；需要文件读写等能力时按 [能力与权限](/config/capabilities) 声明对应 capability。图片等静态资源用 TSX 静态 import，不需要 capability，见 [静态资源](/components/assets)。

## 安装

用 `knock init` 创建的项目会自动引入 SDK，不需要手动安装。

> SDK 是编译期依赖，会打包进每个插件的 bundle，宿主不加载它。SDK 新增纯 TSX 能力不需要升级宿主；调用宿主尚未提供的能力时会得到 `unsupported` 或 `capability-denied` 错误。

## 参考索引

| 页面 | 内容 |
| --- | --- |
| [上下文](/api/context) | `commandContext`、`getPreferenceValues`、`getArguments`、`environment`、运行时原语 |
| [结果与错误](/api/results) | `ok`、`fail`、`report`、`runNoView`、`PluginEffect`、`PluginError`、菜单栏返回值 |
| [反馈与窗口](/api/host) | `showToast`、`showHUD`、`confirm`、`closeView`、`closeLauncher`、`hideWindow`、`showWindow`、`openPluginSettings`、`launchCommand`、`updateCommandMetadata` |
| [系统与上下文](/api/system) | `open`、`showInFinder`、`trash`、`pick*`、`showNotification`、`getSelectedText`、`getApplications` 等 |
| [屏幕与输入](/api/screen) | `getAllDisplays`、`getCursorScreenPoint`、`screenCapture`、`screenColorPick`、`simulateKeyboardTap`、`simulateMouse*` |
| [剪贴板](/api/clipboard) | `copyText`、`copyImage`、`copyFiles`、`readText`、`readImage`、`readFiles`、`paste` |
| [事件](/api/events) | `onEvent` 与生命周期事件 |
| [存储](/api/storage) | `storage`、`PluginCache`、`PluginDatabase`、`secureStorage`、`paths` |
| [UI 组件](/components/) | `knock-sdk/ui` 组件、主题与写法 |

## 与宿主的关系

- **结果回收**：插件通过 `report` 或 `runNoView` 回传结果；宿主解析 `effect` 并执行关闭、提示、粘贴等动作。
- **宿主 API**：SDK 把宿主 API 包装成函数，内部走效果协议、host RPC 或内置模块；失败统一抛 `PluginError`。
- **能力边界**：宿主 API 和底层模块都受 manifest `capabilities` 约束，声明不足时返回 `capability-denied`。
- **兼容性**：宿主忽略不认识的 `effect` 字段与事件；SDK 版本向后兼容，新增 API 不改旧 API 的行为。
