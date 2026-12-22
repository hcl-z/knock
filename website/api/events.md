# 事件

用 `onEvent(name, handler)` 订阅宿主事件，返回取消订阅的函数。

## onEvent

- **类型**：`<T = unknown>(name: string, handler: (payload: T) => void) => () => void`
- **需要 capability**：无

```ts
import { onEvent } from 'knock-sdk'

const off = onEvent('show', () => refresh())
off() // 取消订阅
```

事件只发给当前运行的命令实例；命令结束或插件重载后自动断开。`ready` 由 SDK 在 view 挂载后的下一轮事件循环派发，其余事件经宿主 `host.on` 通道下发。

## enter

- **数据**：无

命令开始运行。

## ready

- **数据**：无

首帧渲染完成。

## show

- **数据**：无

启动器显示（view 命令的视图可见）。

## hide

- **数据**：无

启动器隐藏。

```ts
onEvent('show', () => refresh())
```

## background

- **数据**：`{ schedule?: string }`

后台或定时运行开始；`context.background` 为 `true`。

## menu

- **数据**：`{ id: string }`

托盘菜单里该插件的菜单项被点击，`id` 是菜单项 id。用于 menu-bar 命令或常驻 service：

```ts
onEvent('menu', ({ id }) => {
  if (id === 'sync') void syncNow()
})
```

## schedule

- **数据**：`{ id: string }`

定时任务触发（与 `schedule` 配置配合，见 [命令配置](/config/commands#schedule)）。
