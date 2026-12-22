# 本地开发与热更新

开发插件时不需要反复 `build`、安装 zip、重载插件。在插件项目里运行 `knock dev`，Knock 会自动发现并加载开发中的插件；修改源码保存后，视图自动刷新，构建错误和日志回到终端。

## 快速开始

```bash
cd my-plugin
knock dev
```

如果项目还没有 `nsh.json` 或 `knock-sdk` 依赖（例如只拿到市场仓库的源码快照），`knock dev` 会自动补齐并从 `github:hcl-z/knock` 引入 SDK；需要改用本地 SDK 仓库时设置 `KNOCK_SDK_PATH`。

终端会输出：

```text
开发服务已启动：http://127.0.0.1:54321
会话文件：~/.knock/dev/com.example.myplugin.json
等待 Knock 连接；保存源码会自动重建。按 Ctrl+C 退出。
构建成功 com.example.myplugin rev 1（142ms，3 个文件）
Knock 已连接（com.example.myplugin rev 1）
```

Knock 连上开发服务时，主应用会弹出 `已连接开发插件：<标题>` 提示；保存源码重建后弹出 `开发插件已更新：<标题> rev N`。

然后：

1. 在 Knock 启动器里搜索插件命令，回车打开视图。
2. 修改 `src/` 下的代码并保存。
3. 终端打印「构建成功 … rev N」，Knock 里正在运行的视图自动刷新成新版本。
4. `console.log`、`console.warn`、`console.error` 和运行时错误会显示在终端里。

退出 `knock dev`（`Ctrl+C`）后，Knock 自动移除这个开发插件；如果安装过同 id 的正式版，会切回正式版。

## 工作方式

1. `knock dev` 在 `~/.knock/dev/<pluginId>.json` 写入会话文件，并在 `127.0.0.1` 的随机端口启动开发服务。
2. Knock 轮询 `~/.knock/dev/`，发现会话后向 `/state` 拉取版本号，有变化再拉 `/manifest` 与 `/bundles`，按正常校验加载为开发插件。
3. 保存源码 → CLI 重建并递增 `revision` → Knock 下一轮轮询发现变化 → 重新加载插件并刷新当前视图。
4. 插件里的 `console` 与错误经 Knock 转发到开发服务的 `/log`，显示在终端。

### CLI 侧

- **监听与重建**：监听 `src/**`（含图片等静态资源）和 `plugin.json`（防抖约 150ms），复用 `knock build` 的构建流程；每次成功构建递增 `revision`。构建失败时保留上一次成功的 bundle，把错误打印到终端并记录在服务状态里。
- **本地开发服务**：只监听 `127.0.0.1` 的随机端口，生成一次性 token（每次 `knock dev` 不同）。接口：

  | 接口 | 用途 |
  | --- | --- |
  | `GET /state` | `{ revision, pluginId, manifestHash, error }`，供 Knock 轮询，响应很小 |
  | `GET /manifest` | `plugin.json` 文本 |
  | `GET /bundles` | `{ [key]: source }`（命令名、`widget:<name>`、`resources`），只在 revision 变化时拉取 |
  | `GET /assets/<entryKey>/<path>`（也接受 `/t/<token>/r/<revision>/assets/<entryKey>/<path>`） | 入口的静态资源（图片等），供 Knock 以 `AssetBase::Http` 读取，地址带 revision 避开旧图缓存 |
  | `POST /log` | 接收 Knock 转发的插件日志与错误并打印 |

  请求需带 `x-knock-token` 或 `?token=`。

- **会话登记**：启动后写入 `~/.knock/dev/<pluginId>.json`：

  ```json
  { "pluginId": "com.example.myplugin", "url": "http://127.0.0.1:54321", "token": "…", "pid": 12345, "startedAt": 1766300000000 }
  ```

  Knock 通过这个目录发现开发中的插件，CLI 不需要知道 Knock 的数据目录。退出时删除该文件；启动时清理 pid 已不存在的残留文件。

### Knock 侧

- **发现**：轮询 `~/.knock/dev/*.json`（约 700ms 一次，启动器显示时立即检查），只接受 `127.0.0.1` / `localhost` 地址。
- **加载**：拉取 `/state`，revision 变化时拉取 `/manifest` 和 `/bundles`，按正常的 manifest 校验（schema、id、入口、能力）后构造内存中的开发插件，与已安装插件合并：同 id 时开发版覆盖正式版，并在设置里标记「开发中」。开发插件不写入插件目录，不参与市场和卸载。
- **热更新**（revision 变化时）：
  - 当前打开的命令视图属于该插件：用新的 bundle 重新加载视图（视图回到首帧，状态清空）；
  - 插件的 service：先停旧服务再启新服务；
  - menu-bar 命令重新运行，已打开的 widget 刷新；
  - 命令、关键词、触发器、偏好定义变化时重建命令索引与调度（和重载插件走同一套刷新逻辑）。
- **构建失败**：`error` 非空时保留上一版继续运行，并在启动器上提示构建失败；具体错误在终端看。
- **日志**：SDK 会把 `console.log/warn/error` 和未捕获错误通过宿主转发给 `/log`，终端按「命令名 + 时间」打印；正式安装的插件不转发，只写 Knock 运行日志。
- **断开**：会话文件消失或连续 3 次请求失败时移除开发插件；若正在运行它的命令则关闭视图并提示；同 id 的正式版恢复生效。也可以在启动器「插件管理」里选中开发插件点「断开连接」，保存源码产生新 revision 后会重新连接。
- **界面标记**：开发插件在启动器结果、命令视图标题栏、插件设置页标题和「插件管理」里都带「开发中」标记。

## 开发时的状态与调试

- **视图状态会清空**：热更新是重新加载整个插件 VM（和重新打开命令一样）。需要跨刷新保留的状态（搜索词、草稿、选中项）写入 `storage`，启动时读回来。
- **构建错误**：终端会显示构建报错与文件行号；修正并保存后自动恢复。
- **运行时错误**：no-view 命令或视图里抛出的异常会作为日志出现在终端；命令超时也会提示。
- **权限问题**：开发插件同样按 `plugin.json` 的 `capabilities` 授权，没声明时调用返回 `capability-denied`；改 `capabilities` 保存后自动重新加载。
- **多个插件同时开发**：每个 `knock dev` 一个会话文件，互不影响。
- **同时安装了正式版**：开发版优先；退出 `knock dev` 后切回正式版。

## 排查

| 现象 | 检查 |
| --- | --- |
| Knock 里不出现开发插件 | 终端是否打印了「Knock 已连接」；`~/.knock/dev/<id>.json` 是否存在；Knock 是否为支持开发模式的版本 |
| 改了代码视图没刷新 | 终端是否显示重新构建成功；是否有构建错误；`plugin.json` 里的 `entry` 是否指向修改的文件 |
| 终端没有日志 | 插件是否从 `knock-sdk` 引入（SDK 负责转发 `console`）；代码是否真的执行到 |
| 视图刷新后状态丢了 | 这是热更新的预期行为；把需要保留的状态存进 `storage` |

## 安全

- 开发服务只监听本机回环地址（`127.0.0.1`），token 每次会话不同。
- 开发插件通过用户目录 `~/.knock/dev/` 的会话文件登记，不暴露到局域网，也不跨重启保留。
- 开发插件和正式插件走同一套 manifest 校验与 capability 沙箱。
