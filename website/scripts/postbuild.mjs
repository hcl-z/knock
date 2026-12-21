import { cpSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const dist = join(import.meta.dirname, '..', '.vitepress', 'dist')

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) {
      walk(full)
      continue
    }
    if (!name.endsWith('.html') || name === 'index.html' || name === '404.html') continue
    const target = join(dir, name.slice(0, -'.html'.length), 'index.html')
    if (existsSync(target)) continue
    cpSync(full, target)
  }
}

if (existsSync(dist)) {
  walk(dist)
  console.log('postbuild: copied pages to clean URLs')
}
