# 存储

从 `knock-sdk/storage` 导入。四类存储按用途选：

| 存储 | 用途 | 容量 | 持久 |
| --- | --- | --- | --- |
| `storage` | 配置、小状态、跨命令共享的少量数据 | 约 5MB | 是 |
| `PluginCache` | 缓存、临时结果（LRU + TTL） | 默认 10MB | 是，可清理 |
| `PluginDatabase` | 文档数据库、附件 | 单文档 1MB、单附件 10MB | 是 |
| `secureStorage` | API Key、Token 等敏感值 | 系统钥匙串 | 是 |

```ts
import { storage, PluginCache, PluginDatabase, secureStorage, paths } from 'knock-sdk/storage'
```

声明 `capabilities.storage: true` 后，键值存储与 `${dataDir}` 的读写自动授权（只限插件自己的数据目录）；其他目录按 `fs.read` / `fs.write` 声明（见 [能力与权限](/config/capabilities)）。

## storage

对键值存储的 JSON 封装：值可以是字符串、数字、布尔、对象、数组；键按插件隔离，不需要自己加前缀。

- **类型**：对象，方法如下
- **需要 capability**：`storage`

| 方法 | 说明 |
| --- | --- |
| `getItem<T>(key)` | 读取值，不存在返回 `null`；JSON 解析失败返回 `null` |
| `setItem(key, value)` | 写入任意可 JSON 序列化的值（不接受 `undefined` / `null`） |
| `has(key)` | 是否存在 |
| `keys()` | 全部键名 |
| `removeItem(key)` | 删除一个键 |
| `allItems<T>()` | 读取全部键值 |
| `clear()` | 清空本插件的键值 |
| `subscribe(listener)` | 监听键变化（含其他命令/服务对本存储的修改），返回取消函数 |

```ts
await storage.setItem('settings', { theme: 'light', pageSize: 20 })
const settings = await storage.getItem<{ theme: string; pageSize: number }>('settings')
```

- 写入超限会抛 `PluginError`（`code: 'failed'`）。
- 同一插件的多个命令（view 与 service）共享同一份存储。
- 大块数据（图片、文件、大列表）不要放这里，用 `PluginDatabase` 或直接写 `${dataDir}`。

## PluginCache

磁盘 LRU 缓存，适合接口结果、缩略图路径、最近查询这类可以重新生成的数据。

- **类型**：`class PluginCache`
- **需要 capability**：`storage`（使用缓存目录）

```ts
const cache = new PluginCache({ namespace: 'api', capacity: 10 * 1024 * 1024, ttl: 5 * 60_000 })
await cache.set('repos', JSON.stringify(repos))
const raw = await cache.get('repos')
```

构造选项：

| 选项 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `namespace` | string | `'default'` | 同一插件内按 namespace 分桶隔离 |
| `capacity` | number | `10MB` | 容量上限（字节），超限按最久未使用淘汰 |
| `ttl` | number | 无 | 过期时间（毫秒）；过期条目读取时当作不存在并清除 |

方法（读写返回 Promise，`subscribe` 同步）：

| 方法 | 说明 |
| --- | --- |
| `get(key)` | 读取字符串值，过期或不存在返回 `null` |
| `set(key, value)` | 写入字符串（对象自己 `JSON.stringify`） |
| `has(key)` | 是否存在且未过期 |
| `remove(key)` / `clear()` | 删除 / 清空当前 namespace |
| `subscribe(listener)` | 监听 key 变化，返回取消函数 |

缓存放在 `${cacheDir}`；系统清理缓存目录后自动重建。

## PluginDatabase

类 `db` 的文档数据库：JSON 文件保存在 `${dataDir}`，文档带 `_id` 和 `_rev`。

- **类型**：`class PluginDatabase<T>`
- **需要 capability**：`storage`（使用数据目录）

```ts
const db = new PluginDatabase<Note>({ name: 'notes' })
const saved = await db.put({ _id: 'n1', title: '第一条', body: '内容' })
const note = await db.get('n1')
await db.put({ ...note!, title: '改过的标题' })   // _rev 不匹配抛 conflict
await db.remove('n1')
const docs = await db.allDocs()
await db.bulkDocs([{ _id: 'a', title: 'A', body: '' }])
await db.putAttachment('n1', 'cover.png', 'image/png', bytes)
const attachment = await db.getAttachment('n1', 'cover.png')
```

| 方法 | 说明 |
| --- | --- |
| `get(id)` | 读取文档，不存在返回 `null` |
| `put(doc)` | 新建或更新；带 `_id` 按 id 写入，返回带新 `_rev` 的文档；旧 `_rev` 不一致抛 `conflict` |
| `remove(id)` | 删除文档（连同附件） |
| `allDocs()` | 读取全部文档（按 `_id` 排序） |
| `bulkDocs(docs)` | 批量写入，返回每个文档的结果 |
| `putAttachment(id, name, mime, data)` | 写入附件（`Uint8Array` 或字符串）；同名附件已存在时报错 |
| `getAttachment(id, name)` | 读取附件，返回 `{ mime, bytes }` 或 `null` |

限制与约定：

- 单文档 JSON 不超过 1MB，单附件不超过 10MB；超限抛 `invalid-arguments`。
- 附件存在数据目录的 `attachments/` 下；删除文档时一起删除。
- 并发写入（view 与 service 同时改同一条）通过 `_rev` 检测冲突；捕获 `conflict` 后重新读取再写。
- 每次写入整体重写对应 JSON 文件（先写临时文件再原子替换），不要保存超大数据集；大文件直接存 `${dataDir}`。

## secureStorage

敏感值（API Key、Token、密码）存系统钥匙串，而不是明文文件。

- **类型**：对象，方法如下
- **需要 capability**：`secureStorage`

| 方法 | 说明 |
| --- | --- |
| `get(key)` | 读取，不存在返回 `null` |
| `set(key, value)` | 写入或覆盖 |
| `delete(key)` | 删除 |

```ts
await secureStorage.set('apiToken', 'sk-...')
const token = await secureStorage.get('apiToken')
```

- 存储后端：macOS Keychain、Windows Credential Manager、Linux libsecret；Linux 缺少后端时抛 `unsupported`。
- manifest 里 `type: "password"` 的偏好也存入安全存储，宿主在 `context.preferences` 里给出明文值；插件不需要再存一份。

## paths

- **类型**：只读对象
- **需要 capability**：使用目录时按 `fs` / `storage` 声明

```ts
import { paths } from 'knock-sdk/storage'

paths.dataDir     // 插件数据目录（可持久化）
paths.cacheDir    // 插件缓存目录
paths.homeDir     // 用户主目录
paths.desktop
paths.documents
paths.downloads
paths.temp
```

| 目录 | 说明 | 需要的能力 |
| --- | --- | --- |
| `dataDir` | 插件自己的数据目录（按插件 id 隔离） | `storage` 或 `fs` 声明 `${dataDir}` |
| `cacheDir` | 插件自己的缓存目录 | `storage` 或 `fs` 声明 `${cacheDir}` |
| `homeDir` | 用户主目录 | `fs` 声明 `${homeDir}` |
| `desktop` / `documents` / `downloads` | 常用目录，按平台推算 | `fs` 声明 `${homeDir}` |
| `temp` | 系统临时目录 | `fs` 声明（按需） |

## 选择建议

- 用户可见的设置项 → 写进 manifest 的 `preferences`，宿主提供设置界面（见 [参数与偏好](/config/fields)）。
- 插件内部的小状态、开关 → `storage`。
- 网络请求结果、可重新生成的中间数据 → `PluginCache`。
- 需要按 id 存取、带附件的数据 → `PluginDatabase`。
- Token、密码 → `secureStorage` 或 `password` 偏好。
- 大文件、图片、导出文件 → `fs/promises` 直接写 `${dataDir}` 或用户选择的路径。
