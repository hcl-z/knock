---
layout: home
hero:
  name: Knock 插件开发
  text: 轻敲一下，写出启动器插件
  tagline: 独立命令行工具、统一开发包与本地热更新。用 TSX 和一份 plugin.json，把想法做成 Knock 插件。
  image:
    src: /hero.svg
    alt: Knock 插件开发
  actions:
    - theme: brand
      text: 快速开始
      link: /guide/getting-started
    - theme: alt
      text: 接口总览
      link: /api/
    - theme: alt
      text: 本地热更新
      link: /guide/dev
features:
  - icon:
      src: /icons/cli.svg
      width: 48
      height: 48
    title: 独立命令行工具
    details: knock init 创建项目，knock build 产出可安装的 zip，knock dev 本地热更新；插件是独立项目，不需要克隆仓库。
    link: /guide/cli
    linkText: 命令行工具
  - icon:
      src: /icons/manifest.svg
      width: 48
      height: 48
    title: 声明式清单
    details: plugin.json 描述命令、触发器、参数与偏好、小组件和能力，启动器负责索引、匹配与展示。
    link: /config/plugin-json
    linkText: 配置参考
  - icon:
      src: /icons/sdk.svg
      width: 48
      height: 48
    title: 统一开发包
    details: 从 knock-sdk、knock-sdk/ui、knock-sdk/storage 引入上下文、宿主接口、组件与存储，不需要直接依赖底层运行时。
    link: /api/
    linkText: 接口总览
  - icon:
      src: /icons/ui.svg
      width: 48
      height: 48
    title: 界面组件
    details: knock-sdk/ui 薄包装底层组件，统一默认样式与主题 token；图片等静态资源直接 import。
    link: /components/
    linkText: 组件与主题
  - icon:
      src: /icons/bolt.svg
      width: 48
      height: 48
    title: 本地热更新
    details: knock dev 监听源码与资源，保存后自动重建并刷新视图；构建错误和日志回到终端。
    link: /guide/dev
    linkText: 开发与调试
  - icon:
      src: /icons/shield.svg
      width: 48
      height: 48
    title: 受控能力
    details: 每个宿主接口对应一项能力，按 capabilities 授权；未声明时返回 capability-denied，平台差异明确。
    link: /config/capabilities
    linkText: 能力与权限
---

<div class="home-page">

<section class="home-section">
  <div class="home-section-head">
    <span class="home-eyebrow">三步开始</span>
    <h2>从空目录到热更新，只要三条命令</h2>
    <p>准备 Node.js 24+ 和 Knock 启动器。项目模板内置一份清单、一个视图命令和一个后台命令。</p>
  </div>
  <div class="home-step-grid">
    <div class="home-step">
      <div class="home-step-no">01</div>
      <h3>创建项目</h3>
      <p>生成 <code>plugin.json</code>、入口文件和开发包依赖，得到一个独立的插件项目。</p>
      <div class="home-step-code">knock init hello</div>
    </div>
    <div class="home-step">
      <div class="home-step-no">02</div>
      <h3>写入口</h3>
      <p>用 TSX 和 <code>knock-sdk/ui</code> 组件写界面；在清单里声明命令、触发器和需要的能力。</p>
      <div class="home-step-code">src/index.tsx</div>
    </div>
    <div class="home-step">
      <div class="home-step-no">03</div>
      <h3>保存即刷新</h3>
      <p>本地开发用热更新，保存后视图自动刷新；需要交付时打包成可安装的 zip。</p>
      <div class="home-step-code">knock dev · knock build</div>
    </div>
  </div>
</section>

<section class="home-section">
  <div class="home-section-head">
    <span class="home-eyebrow">文档地图</span>
    <h2>按任务找到需要的那一页</h2>
    <p>配置和接口按条目拆分，每一项都带类型、必填与默认值；页面右侧目录可以直接当速查表。</p>
  </div>
  <div class="home-doc-grid">
    <div class="home-doc-card">
      <div class="home-doc-head">
        <img src="/icons/guide.svg" alt="" width="36" height="36" />
        <div>
          <strong>指南</strong>
          <span>从创建项目到发布上架</span>
        </div>
      </div>
      <div class="home-doc-links">
        <a href="guide/getting-started">快速开始</a>
        <a href="guide/cli">命令行工具</a>
        <a href="guide/dev">本地开发与热更新</a>
        <a href="guide/publish">构建与发布</a>
      </div>
    </div>
    <div class="home-doc-card">
      <div class="home-doc-head">
        <img src="/icons/config.svg" alt="" width="36" height="36" />
        <div>
          <strong>配置</strong>
          <span>插件清单与各项声明</span>
        </div>
      </div>
      <div class="home-doc-links">
        <a href="config/plugin-json">插件清单</a>
        <a href="config/commands">命令</a>
        <a href="config/triggers">触发器</a>
        <a href="config/fields">参数与偏好</a>
        <a href="config/capabilities">能力与权限</a>
      </div>
    </div>
    <div class="home-doc-card">
      <div class="home-doc-head">
        <img src="/icons/api.svg" alt="" width="36" height="36" />
        <div>
          <strong>接口</strong>
          <span>上下文、宿主能力与存储</span>
        </div>
      </div>
      <div class="home-doc-links">
        <a href="api/">接口总览</a>
        <a href="api/context">上下文</a>
        <a href="api/results">结果与错误</a>
        <a href="api/host">反馈与窗口</a>
        <a href="api/system">系统与上下文</a>
        <a href="api/screen">屏幕与输入</a>
        <a href="api/clipboard">剪贴板</a>
        <a href="api/events">事件</a>
        <a href="api/storage">存储</a>
      </div>
    </div>
    <div class="home-doc-card">
      <div class="home-doc-head">
        <img src="/icons/components.svg" alt="" width="36" height="36" />
        <div>
          <strong>组件</strong>
          <span>组件、主题与界面写法</span>
        </div>
      </div>
      <div class="home-doc-links">
        <a href="components/">组件与主题</a>
        <a href="components/layout">布局与内容</a>
        <a href="components/form">表单控件</a>
        <a href="components/content">内容与弹层</a>
        <a href="components/assets">静态资源</a>
        <a href="components/patterns">界面写法</a>
      </div>
    </div>
    <div class="home-doc-card">
      <div class="home-doc-head">
        <img src="/icons/reference.svg" alt="" width="36" height="36" />
        <div>
          <strong>参考</strong>
          <span>平台差异、示例与迁移</span>
        </div>
      </div>
      <div class="home-doc-links">
        <a href="guide/migration">从 Raycast 与 uTools 迁移</a>
        <a href="resources/platforms">平台差异</a>
        <a href="resources/examples">示例</a>
      </div>
    </div>
  </div>
</section>

</div>

<div class="home-section-head home-section-head-code">
  <span class="home-eyebrow">代码一览</span>
  <h2>一份清单，一个入口</h2>
  <p>把下面三块放在一起，就是一个可以运行的最小插件。</p>
</div>

::: code-group

```json [plugin.json]
{
  "schema": 1,
  "id": "com.example.hello",
  "name": "hello",
  "title": "Hello",
  "description": "一个最小的 Knock 插件",
  "author": "Your Name",
  "version": "1.0.0",
  "build": 1,
  "icon": "👋",
  "categories": ["Utilities"],
  "runtime": { "nsh": ">=0.10.0 <0.11.0" },
  "commands": [
    {
      "name": "hello",
      "title": "Hello",
      "mode": "view",
      "entry": "src/index.tsx",
      "keywords": ["hello", "你好"]
    }
  ],
  "capabilities": {}
}
```

```tsx [src/index.tsx]
import { commandContext, mount } from 'knock-sdk'
import { Text, View } from 'knock-sdk/ui'

const context = commandContext()

function Hello() {
  return (
    <View style={{ flex: 1, padding: 18, gap: 8 }}>
      <Text style={{ fontSize: 16, fontWeight: 600 }}>Hello</Text>
      <Text style={{ fontSize: 14, color: '#6e6e73' }}>
        {context.arguments.name ? `你好，${context.arguments.name}` : '在启动器里输入 hello 就能打开我。'}
      </Text>
    </View>
  )
}

mount(Hello)
```

```bash [终端]
knock init hello --id com.example.hello --title "Hello"
cd hello

knock dev     # 本地热更新：保存后视图自动刷新
knock build   # 打包：产出 dist/com.example.hello.zip
```

:::
