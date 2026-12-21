# 架构文档

按主题记录系统当前的结构、边界和流程。开始改动前先读 [`overview.md`](./overview.md)，再按任务读对应主题。

| 主题 | 文档 | 什么时候读 |
| --- | --- | --- |
| 总览 | [`overview.md`](./overview.md) | 每次开始工作前；分层、运行时边界、启动流程 |
| 启动器 Shell | [`shell.md`](./shell.md) | 改窗口、状态、视图切换、结果列表、动作面板、快捷键 |
| 搜索与触发器 | [`search-and-triggers.md`](./search-and-triggers.md) | 改结果排序、匹配、拼音、拖放/文本/图片触发、参数表单、使用记录 |
| 后台与原生扩展 | [`background-and-native.md`](./background-and-native.md) | 改命令运行、MiniApp 边界、调度、托盘/菜单栏、小组件 |
| 文件搜索 | [`files.md`](./files.md) | 改文件索引、快照、搜索评分、主窗口文件分组 |
| 插件平台 | [`plugins.md`](./plugins.md) | 改 manifest、能力校验、插件加载、安装/版本/市场/信任 |
| App 发现与启动 | [`apps.md`](./apps.md) | 改系统 App 扫描、图标、启动、跨平台适配 |
| 数据与权限 | [`data.md`](./data.md) | 改数据目录、持久化文件、nsh capability 边界 |
| 插件源码与市场包 | [`market-plugins.md`](./market-plugins.md) | 改 Format JSON / TinyPNG / 剪贴板历史源码，或插件市场包的构建流程 |

约定：文档只描述当前结构（职责、关系、流程、边界），不写历史方案、不逐条罗列文件路径和数据类型；改机制时同步改对应主题文档。

## 参考与后续方案

- [`references.md`](./references.md)：Tinycast 与 Rubick 值得学习的内容汇总。
- [`plans/README.md`](./plans/README.md)：后续方案（实现前的设计约定，落地后把机制同步回各主题架构文档）。
- [`plans/tech-verification.md`](./plans/tech-verification.md)：实现前要确认的机制与已验证结论。
