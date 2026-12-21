# 技术验证

实现前要确认的机制。已验证的标「已确认」并给出结论，未验证的写清验证方法和它影响哪个方案。

| 编号 | 问题 | 验证方法 | 影响 |
| --- | --- | --- | --- |
| V1 | `AppView` 有没有不卸载就隐藏的接口 | 查 `nsh-platform-macos` 的 `AppView` API 与 `nsh-engine` 的运行时 | 方案 7（已放弃视图热缓存，结论：没有 pause/resume，隐藏即 unload） |
| V2 | 宿主能不能主动给插件推事件 | `HostChannel.send` 已存在（`nsh-engine` 的 `host_channel.rs`），`host.on` 在 TSX 侧可监听 | 方案 7 生命周期事件（已确认可行） |
| V3 | 插件能不能写自己的数据目录 | 常驻 service 模式下 `fs` 能力是否放行；`${dataDir}` 在 service 与 view 里是否同一个目录 | 方案 5 存储拆分 |
| V4 | 能不能给窗口开保存对话框 | 查 `nsh-core` 的文件对话框 API | 方案 8（已确认：只有选文件/目录，没有保存对话框，导出只能写数据目录再提示路径） |
| V5 | 辅助功能权限与合成按键 | `nsh` 的 accessibility 只有 `announce` / `setAccessibilityFocus`，发合成 Cmd+V 必须走原生 CGEvent | 方案 2 粘贴回前一应用（只能 macOS，且要用户授权） |
| V6 | 组合输入期间各平台的行为 | `onCompositionChange` 的 `composing` 标记在 macOS 上是否可靠；提交文本是否先于组合结束到达 | 方案 3 IME |
| V7 | 能否给子进程发额外二进制 | `nsh package` 的产物布局与 `ext/plugins-native` 的分发方式 | 方案 4 helper 进程（已降级为不做） |
| V8 | `Input` 的 `pasteBehavior` 与 `onPaste` 的文件/图片字段 | `pasteBehavior="report"` 时 `onPaste` 是否带 `files` / `uris` | 方案 1 粘贴上下文 |

## 已确认的结论

- **V1**：`AppView` 只有 `load` / `stop`，没有 pause/resume。隐藏视图必然卸载，保留状态只能靠自己缓存数据。
- **V2**：`HostChannel.send` 存在，可向运行中的插件推事件；TSX 侧用 `host.on` 订阅。宿主→插件事件通道可行。
- **V4**：文件对话框只有选文件、选目录、多选、过滤器，没有保存对话框。备份导出只能写进数据目录，再把路径告诉用户。
- **V5**：合成按键要自己写原生模块并申请辅助功能权限，只能做 macOS 首期，且必须能优雅降级。
