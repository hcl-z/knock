# 命令行工具

`knock` 是独立的插件开发命令行工具，负责创建项目（`init`）、打包（`build`）、本地热更新开发（`dev`）和发布到插件市场（`publish`）。插件是独立项目，不需要 clone 任何仓库；CLI 自带模板、构建和开发服务。

## 安装

```bash
npm install -g knock-plugin-cli
```

装好后命令名是 `knock`。需要：

- Node.js 24+
- Knock 启动器（用于运行和调试插件）

也可以不全局安装，用 `npx knock-plugin-cli <命令>`。

## knock init

创建插件项目：

```bash
knock init my-plugin --id com.example.myplugin --title "My Plugin"
```

不传参数时使用默认值：目录名 `my-plugin`、id `com.example.my-plugin`、标题同目录名。

| 选项 | 说明 |
| --- | --- |
| `[dir]` | 项目目录名，默认用插件名 |
| `--id <id>` | 插件 id（反向域名，如 `com.example.myplugin`）；不传时用 `com.example.<name>` |
| `--title <title>` | 显示标题；默认用目录名 |
| `--template <name>` | 模板，默认 `basic` |

`knock init` 会：

1. 从内置模板生成独立项目；
2. 生成 `plugin.json` 和 `nsh.json` / `nsh.lock`，自动把 `knock-sdk` 加进依赖（`github:hcl-z/knock`）；
3. 打印下一步命令。

生成的项目结构：

```text
my-plugin/
  plugin.json        清单
  nsh.json           依赖：knock-sdk
  nsh.lock
  tsconfig.json
  .gitignore
  README.md
  src/
    index.tsx        view 命令入口（knock-sdk/ui 列表 + 搜索 + 快捷键）
    run.ts           no-view 命令入口
    logo.svg         静态资源示例（TSX 里直接 import）
```

源码里从 `knock-sdk` 的入口引入：

```tsx
import { commandContext, showToast, copyText, signal, mount } from 'knock-sdk'
import { View, Text, List, Input } from 'knock-sdk/ui'
```

## knock build

在插件项目根目录（有 `plugin.json` 的目录）运行：

```bash
knock build
```

构建过程：

1. 读取 `plugin.json`，检查必填字段与入口文件；如果项目缺少 `nsh.json` 或 `knock-sdk` 依赖（例如直接 clone 市场仓库的源码快照），会自动创建 `nsh.json` 并执行 `nsh add github:hcl-z/knock`（设置 `KNOCK_SDK_PATH` 时改用本地 SDK 仓库）；
2. 对每个命令入口、小组件入口、资源入口分别构建，产出单文件 bundle；
3. 打成 `dist/<id>.zip`，格式：

   ```text
   plugin.json
   bundles/<命令名>.js
   bundles/widget-<小组件名>.js      （如果有 widgets）
   bundles/resources.js             （如果有 resources）
   assets/<entryKey>/…              （静态 import 的资源，见「静态资源 assets」）
   ```

4. 打印 zip 路径、大小和 sha256 哈希（与 Knock 安装校验、市场索引使用的算法一致）。

| 选项 | 说明 |
| --- | --- |
| `--out <dir>` | 输出目录，默认 `dist` |
| `--json` | 输出机器可读的构建结果（路径、大小、哈希） |

产物可以直接在 Knock 里安装：打开「设置 → 插件」→「从 zip 安装…」，选择 `dist/<id>.zip`。

## knock dev

本地热更新开发：监听源码，保存后自动重建，Knock 自动加载并刷新正在运行的插件视图；构建错误和 `console` 日志显示在终端。

```bash
knock dev
```

不需要安装 zip，也不需要手动重载。完整机制、调试方法和限制见 [本地开发与热更新](/guide/dev)。

## 常用工作流

日常开发用 `knock dev`：

```bash
knock init my-plugin
cd my-plugin
knock dev
# 在 Knock 里打开命令，修改 src/ 保存，视图自动刷新
```

需要生成安装包或发布时用 `knock build`：

```bash
knock build
# dist/com.example.myplugin.zip
```

## 其他

```bash
knock --help
knock --version
```

## knock publish

构建插件并写入本地 `hcl-z/knock-plugins` 仓库：

```bash
knock publish --repo ../knock-plugins --commit --push
```

| 选项 | 说明 |
| --- | --- |
| `--repo <dir>` | `knock-plugins` 仓库目录；省略时依次查找 `KNOCK_PLUGINS_DIR`、当前目录及父目录、同级 `../knock-plugins` |
| `--dry-run` | 只构建并打印会写入的文件，不改仓库 |
| `--commit` | 写入后 `git add` 并提交 |
| `--push` | 提交后 `git push`（隐含 `--commit`） |

`knock publish` 会先执行 `knock build`（在插件自己的项目里构建，SDK 版本由当前项目的 `nsh.lock` 决定），把源码（`plugin.json`、`src/`、`README.md`）复制到仓库的 `plugins/<id>/`，把 zip 复制到 `packages/<id>.zip`，并运行仓库的 `scripts/generate-marketplace.mjs` 校验包、生成 `marketplace.json`。市场仓库不重新构建插件，也不维护共享的 SDK 锁；没有 `--commit` 时只改工作区文件，打印下一步提示。
