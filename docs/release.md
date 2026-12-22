# 打包与发布

## 发布流程

- GitHub Actions 的 `release` 工作流在 macOS runner 上完成发布；推 `v*` tag 或手动 workflow_dispatch 触发，tag 必须是 `v` + `app/nsh.json` 的 `version`，已存在的 release 不再重发。
- `nsh package --target macos --sign -` 产出 ad hoc 签名的 `Knock.app` 和更新归档 `Knock-<version>-macos-aarch64.tar.gz`（`app/nsh.json` 的 `updater` 配了 `github` 和 `publicKey` 才有归档）。
- CI 从仓库 secret `NSH_UPDATE_KEY` 写 `keys/update.secret`，用 `nsh update-manifest --entry app` 生成 `latest.json` 和 `latest.json.sig`，`--base-url` 指向 `releases/download/<tag>`；应用读 `releases/latest/download/latest.json`，草稿和预发布不推。
- 归档、补丁、`latest.json`、`latest.json.sig` 作为同一个 GitHub Release 的 assets 上传。

## 增量包

- CI 取上一个正式 release 的 `Knock-*-macos-*.tar.gz`，作为 `--previous` 传给 `nsh update-manifest`，生成 `Knock-<version>-macos-aarch64.from-<上一版>.patch`，并写进 `latest.json` 的 `deltas`。
- 应用装的是上一版、且本机文件与发布版一致时下载补丁，在本机用已安装的文件重建新版本再安装；不是上一版（跨版本、全新安装）、清单里没有对应补丁、本机文件被改过、补丁失败或结果校验不过时回退到整包下载。

## 构建缓存

- 工作流用 `actions/cache` 缓存 `app/target/runner` 和 `~/.cargo/registry`、`~/.cargo/git`，key 按 `app/ext/**/Cargo.lock`、`Cargo.toml` 的哈希，restore key 带 `runner-macos-` 前缀。
- 应用带原生 crate（`plugins-native`），`nsh package` 要编译 release runner（fat LTO）；不缓存时一次发布约 13 分钟，命中缓存后只重打包。

## 版本与检查时机

- `app/nsh.json` 的 `version` 是 semver，`build` 每次发布递增；`CHANGES.md` 既是 Release 说明，也是 `latest.json` 的 `notes`。
- 应用只在启动时检查更新一次：`App.tsx` 初始化完成后调 `checkForUpdates()`。打包运行时 `shellInfo().version` 有值，走 `nsh/updater`；开发运行版本为空，不检查。
