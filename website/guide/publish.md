# 构建与发布

插件项目是独立的：`knock init` 创建，`knock build` 打包，SDK 版本由插件项目自己的 `nsh.lock` 锁定。Knock 的插件市场索引由 GitHub 仓库 `hcl-z/knock-plugins` 维护——仓库保存源码快照、作者构建好的插件包 `packages/<id>.zip` 和 `marketplace.json`；**市场仓库不从源码重建插件**，所以不同插件可以使用不同的 SDK 版本。Knock 从 `marketplace.json` 拉取市场列表，用户点击安装时下载 zip 并校验哈希。

插件作者不需要 clone `knock-plugins` 来构建或调试插件；只有发布时才需要把产物写进该仓库。

## 构建

在插件项目根目录运行：

```bash
knock build
```

产物是 `dist/<id>.zip`，内部结构：

```text
plugin.json
bundles/<命令名>.js
bundles/widget-<小组件名>.js      （如果有 widgets）
bundles/resources.js             （如果有 resources）
assets/<entryKey>/…              （静态 import 的资源）
```

- 每个命令入口编译成单文件 bundle；SDK 等依赖已打进 bundle；静态 import 的资源放在 `assets/<entryKey>/…`。
- 构建发生在插件自己的项目里，读取该项目的 `nsh.json` / `nsh.lock`；市场仓库没有共享的 SDK 依赖或构建脚本，CI 也不会重打包。
- zip 里不能有绝对路径或 `..`；Knock 安装时会规范化路径并拒绝越界条目。
- 构建输出会打印 zip 路径、大小与 sha256 哈希；`--out` 可以改输出目录，`--json` 输出机器可读结果。

## 本地安装验证

开发阶段用 `knock dev` 热更新（见 [本地开发与热更新](/guide/dev)）；需要交付或发布时再 `knock build`。

在 Knock 的「设置 → 插件」里点 **从 zip 安装…**，选择 `dist/<id>.zip`；在启动器里测试搜索、触发、权限提示与卸载。修改代码后重新构建，再安装新 zip 或点「重载插件」。

## 哈希与索引

`marketplace.json` 里每个插件的 `hash` 是整个包文件的哈希，算法与 Knock 安装时一致：

```text
把 zip 内所有文件按路径字典序排序，
对每个文件依次拼接：路径 UTF-8 字节 + \0 + 文件内容字节 + \0，
对拼接结果做 sha256，输出十六进制字符串。
```

`marketplace.json` 由仓库 CI 生成，不要手改：

```json
{
  "version": 1,
  "updatedAt": "2026-12-21T07:44:14.314Z",
  "plugins": [
    {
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
      "permissions": ["剪贴板"],
      "downloadUrl": "https://raw.githubusercontent.com/hcl-z/knock-plugins/main/packages/com.example.hello.zip",
      "hash": "<sha256>",
      "size": 12345,
      "minRuntime": ">=0.10.0 <0.11.0"
    }
  ]
}
```

| 字段 | 来源 |
| --- | --- |
| `id`、`name`、`title`、`description`、`author`、`version`、`build`、`icon`、`categories`、`keywords` | 插件 `plugin.json` |
| `permissions` | 由 `capabilities` 翻译成中文权限标签（如「剪贴板」「网络访问」「文件选择器」） |
| `downloadUrl` | `https://raw.githubusercontent.com/hcl-z/knock-plugins/main/packages/<id>.zip` |
| `hash` / `size` | 构建出的 zip |
| `minRuntime` | `runtime.nsh` |

- 插件没有任何变化时 `updatedAt` 保持不变。
- Knock 拉取 `marketplace.json` 时带时间戳参数避开缓存，成功后缓存到数据目录的 `market-cache.json`；网络失败时回退本地缓存并提示。

## 发布到插件市场

1. 在插件自己的项目里用 `knock build` 构建出 `dist/<id>.zip`，在本地安装验证。
2. 递增 `plugin.json` 的 `version`（按 SemVer）或同版本内递增 `build` 后重新构建。
3. 运行 `knock publish --repo ../knock-plugins`（可加 `--commit` / `--push`）把构建好的 zip 和源码快照写入 `hcl-z/knock-plugins`：源码（`plugin.json`、`README.md`、`src/`）放进 `plugins/<id>/`，zip 放进 `packages/<id>.zip`，并运行仓库的校验与 `marketplace.json` 生成脚本。详细选项见 [命令行工具](/guide/cli#knock-publish)。
4. 仓库的 CI 会校验包内 `plugin.json` 与源码快照一致、各入口 bundle 齐全，并再次更新 `marketplace.json`；合并到 `main` 后，用户在 Knock 的「插件市场」里就能看到新版本。

### 版本规则

- 同一个 `version` 不能重复安装；改了代码必须递增 `version` 或 `build`。
- 不允许降级安装（市场里低版本不会覆盖高版本）。
- `id` 一旦发布不要修改；用户数据、存储目录都按 `id` 隔离。
- `runtime.nsh` 写清楚支持的运行时版本范围（如 `>=0.10.0 <0.11.0`）。

## 发布清单

- [ ] `plugin.json` 字段完整：`schema`、`id`、`name`、`title`、`description`、`author`、`version`、`build`、`icon`、`categories`、`keywords`、`runtime.nsh`
- [ ] 每个命令的 `entry` 文件存在，`knock build` 无报错
- [ ] 只申请用到的 capability；高风险能力在描述里说明用途
- [ ] 界面在窗口尺寸变化下不溢出，长文本有省略
- [ ] 没有调试代码、多余的 `console.log` 和本地路径
- [ ] 静态资源在入口目录内、已打进 zip 的 `assets/`
- [ ] 安装、运行、重载、卸载都验证过
- [ ] 卸载后不残留用户数据（需要保留的写进文档）
- [ ] README 说明功能、权限、使用方式和已知限制

## 安全与审核

- 插件运行在沙箱里，`capabilities` 之外的能力不可用；市场详情页会列出插件申请的权限，用户在安装前确认。
- 不要尝试绕过能力模型（例如通过外部命令读写未授权目录）；高风险的 `process` 能力默认不提供。
- 插件市场下载只允许 HTTPS 地址；本地测试可用本地 HTTP 地址（`127.0.0.1` / `localhost`）。
- 包哈希不匹配或信任校验失败时，Knock 会拒绝安装并提示原因。
