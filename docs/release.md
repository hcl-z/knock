# 打包与发布

## 发布流程

- GitHub Actions 的 `release` 工作流在 macOS runner 上完成发布；推 `v*` tag 或手动 workflow_dispatch 触发，tag 必须是 `v` + `app/nsh.json` 的 `version`，已存在的 release 不再重发。
- `nsh package --target macos --sign "Knock Self-Signed"` 用固定自签名证书签名，产出 `Knock.app` 和更新归档 `Knock-<version>-macos-aarch64.tar.gz`（`app/nsh.json` 的 `updater` 配了 `github` 和 `publicKey` 才有归档）。
- CI 从仓库 secret `NSH_UPDATE_KEY` 写 `keys/update.secret`，用 `nsh update-manifest --entry app` 生成 `latest.json` 和 `latest.json.sig`，`--base-url` 指向 `releases/download/<tag>`；应用读 `releases/latest/download/latest.json`，草稿和预发布不推。
- 归档、补丁、`latest.json`、`latest.json.sig` 作为同一个 GitHub Release 的 assets 上传。

## 签名

- 用固定的自签名证书 `Knock Self-Signed` 而不是 ad-hoc：macOS 的 TCC 授权（文件夹、辅助功能）按代码签名的 designated requirement 识别，ad-hoc 每次构建 CDHash 都变，权限会失效；同一张证书签出来的 App 是 `identifier "com.example.nshplugins" and certificate leaf = H"<证书哈希>"`，跨版本不变，更新后授权保留。从旧的 ad-hoc 版本升到第一个自签名版本会再提示一次。
- CI 从仓库 secrets `MACOS_SIGN_P12`（base64 的 `.p12`）和 `MACOS_SIGN_PASSWORD` 导入证书到临时 keychain，标记代码签名可信、加入 keychain 搜索列表，再 `nsh package --sign "Knock Self-Signed"`；结束时删除临时 keychain 和证书文件。
- 换证书时用同一个 CN 重新生成并替换两个 secrets，已装客户端会再提示一次权限：

```sh
openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -keyout key.pem -out cert.pem \
  -subj "/CN=Knock Self-Signed" \
  -addext "basicConstraints=critical,CA:false" \
  -addext "keyUsage=critical,digitalSignature" \
  -addext "extendedKeyUsage=critical,codeSigning"
openssl pkcs12 -export -legacy -inkey key.pem -in cert.pem -name "Knock Self-Signed" -out cert.p12
base64 -i cert.p12 | tr -d '\n' | gh secret set MACOS_SIGN_P12 --repo hcl-z/knock
gh secret set MACOS_SIGN_PASSWORD --repo hcl-z/knock
```

## OTA（.nshpkg）

- 应用优先用 OTA：清单里的 `package` 指向签名的 TSX 代码包 `<id>-<build>.nshpkg`。只有 TSX 的改动走 OTA；需要新 runtime、Rust crate、capabilities 等改动的发新 app。
- 密钥：`nsh keygen keys/root`（离线）和 `nsh keygen keys/release`，`nsh certify --root keys/root.secret --key keys/release.pub --apps <app id> -o keys/release.cert`；`app/nsh.json` 的 `updater.packages.roots` 放 root 公钥。
- CI 用 `nsh publish --key keys/release.secret --cert keys/release.cert -o dist/<id>-<build>.nshpkg` 出包，`nsh update-manifest --package` 把它写进 `latest.json` 的 `package`；仓库 secrets：`NSH_RELEASE_KEY`、`NSH_RELEASE_CERT`、`NSH_UPDATE_KEY`。
- 包在下次启动或 `restartToPackage()` 重启时生效；首次启动有 10 秒试运行，失败自动回滚到之前的版本。

## 增量包

- CI 取上一个正式 release 的 `Knock-*-macos-*.tar.gz`，作为 `--previous` 传给 `nsh update-manifest`，生成 `Knock-<version>-macos-aarch64.from-<上一版>.patch`，并写进 `latest.json` 的 `deltas`。
- 应用装的是上一版、且本机文件与发布版一致时下载补丁，在本机用已安装的文件重建新版本再安装；不是上一版（跨版本、全新安装）、清单里没有对应补丁、本机文件被改过、补丁失败或结果校验不过时回退到整包下载。

## 构建缓存

- 工作流用 `actions/cache` 缓存 `app/target/runner` 和 `~/.cargo/registry`、`~/.cargo/git`，key 按 `app/ext/**/Cargo.lock`、`Cargo.toml` 的哈希，restore key 带 `runner-macos-` 前缀。
- 应用带原生 crate（`plugins-native`），`nsh package` 要编译 release runner（fat LTO）；不缓存时一次发布约 13 分钟，命中缓存后只重打包。

## 版本与检查时机

- `app/nsh.json` 的 `version` 是 semver，`build` 每次发布递增；`CHANGES.md` 既是 Release 说明，也是 `latest.json` 的 `notes`。
- 应用在启动时检查更新一次：`App.tsx` 初始化完成后调 `checkForUpdates()`，静默检查（没更新不提示），先查 OTA 包，没有再看整包。⌘K 面板的「检查更新」是手动检查，没更新时显示「已是最新版本」。打包运行时 `shellInfo().version` 有值，走 `nsh/updater`；开发运行版本为空，不检查。
