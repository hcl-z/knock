import { expect, open, test } from "nsh/test";

const index = {"version": 1, "updatedAt": "2026-12-21T07:44:14.314Z", "plugins": [{"id": "com.example.plugins.clipboard", "name": "clipboard", "title": "剪贴板历史", "description": "自动记录复制的文本和图片，随时搜索并再次复制", "author": "Example", "version": "1.0.0", "build": 1, "icon": "lucide:clipboard-list", "categories": ["Utilities"], "keywords": ["clipboard", "剪贴板", "历史", "history", "paste", "粘贴"], "permissions": ["剪贴板监控", "插件存储"], "downloadUrl": "https://raw.githubusercontent.com/hcl-z/knock-plugins/main/packages/com.example.plugins.clipboard.zip", "hash": "cc1bf223748955b8b55ce28addc190a36bb355ed4bda20259bd7657d7b110083", "size": 24159, "minRuntime": ">=0.10.0 <0.11.0"}, {"id": "com.example.plugins.json", "name": "json", "title": "Format JSON", "description": "格式化、压缩 JSON，并把剪贴板里的 JSON 整理好写回去", "author": "Example", "version": "1.0.0", "build": 1, "icon": "{ }", "categories": ["Developer Tools"], "keywords": ["json", "format", "格式化"], "permissions": ["剪贴板", "AI 工具"], "downloadUrl": "https://raw.githubusercontent.com/hcl-z/knock-plugins/main/packages/com.example.plugins.json.zip", "hash": "91f407d3b290028e27fdecf1c28cf72c0a8eb768ed69112bffb58a858c91693a", "size": 14837, "minRuntime": ">=0.10.0 <0.11.0"}, {"id": "com.example.plugins.tinypng", "name": "tinypng", "title": "TinyPNG 压缩图片", "description": "用 TinyPNG 批量压缩 PNG / JPEG / WebP / AVIF / JXL 图片，可转换格式并覆盖原图", "author": "Example", "version": "1.0.0", "build": 1, "icon": "🖼", "categories": ["Utilities", "Photos"], "keywords": ["tinypng", "compress", "image", "压缩图片", "图片压缩"], "permissions": ["网络访问", "文件访问", "文件选择器", "剪贴板", "打开链接", "插件存储", "系统调用"], "downloadUrl": "https://raw.githubusercontent.com/hcl-z/knock-plugins/main/packages/com.example.plugins.tinypng.zip", "hash": "9e8893f8e59ab60538aa7cbddc33749a1b410179472b146380beb1c5b3e3252c", "size": 358830, "minRuntime": ">=0.10.0 <0.11.0"}]};

test("opens plugin detail from the market list", async () => {
  const app = await open("./App.tsx", {
    network: {
      "GET https://raw.githubusercontent.com/hcl-z/knock-plugins/main/marketplace.json*": { status: 200, body: index },
    },
  });
  await app.keyboard.press("mod+k");
  await app.press("插件市场");
  await app.waitFor("text:Format JSON");
  expect(app.texts()).toContain("Format JSON");
  await app.press("Format JSON");
  await app.waitFor("text:所需权限");
  expect(app.texts()).toContain("所需权限");
});

test("re-enters the market after a slow index load and opens detail", async () => {
  const app = await open("./App.tsx", {
    network: {
      "GET https://raw.githubusercontent.com/hcl-z/knock-plugins/main/marketplace.json*": { status: 200, body: index, delay: 800 },
    },
  });
  await app.keyboard.press("mod+k");
  await app.press("插件市场");
  expect(app.texts()).not.toContain("Format JSON");
  expect(app.texts()).not.toContain("没有找到匹配的插件");
  await app.keyboard.press("escape")
  await app.keyboard.press("mod+k");
  await app.press("插件市场");
  await app.waitFor("text:Format JSON", { timeout: 5000 });
  expect(app.texts()).toContain("Format JSON");
  await app.press("Format JSON");
  await app.waitFor("text:所需权限");
  expect(app.texts()).toContain("所需权限");
});
