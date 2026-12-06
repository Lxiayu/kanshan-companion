import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(entries.map((entry) => entry.isDirectory() ? filesUnder(join(directory, entry.name)) : [join(directory, entry.name)]))
  return nested.flat()
}

test('源码与构建产物不包含 CloudBase、旧命名空间或跨仓库依赖', async () => {
  const roots = ['src', 'dist']
  const forbidden = [/@cloudbase/i, /fanqieclock/i, /\.\.\/frontend/i, /\.\.\/cloudfunctions/i, /UserProvider/i, /sync-engine/i]
  for (const root of roots) {
    for (const file of await filesUnder(root)) {
      if (!/\.(js|jsx|css|html)$/.test(file)) continue
      const text = await readFile(file, 'utf8')
      for (const pattern of forbidden) assert.equal(pattern.test(text), false, `${file} 命中禁用依赖 ${pattern}`)
    }
  }
})

test('静态首页包含 CSP 且没有远程脚本或旧 PWA 配置', async () => {
  const html = await readFile('dist/index.html', 'utf8')
  assert.match(html, /Content-Security-Policy/)
  assert.match(html, /script-src 'self'/)
  assert.doesNotMatch(html, /<script[^>]+src="https?:/)
  assert.doesNotMatch(html, /manifest\.json/)
})

test('构建产物包含全部官方看山 GIF', async () => {
  const files = await filesUnder('dist/kanshan')
  for (const name of ['idle', 'greeting', 'sway', 'computer', 'sleepy', 'dribble']) {
    assert.ok(files.some((file) => file.endsWith(`${name}.gif`)), `缺少 ${name}.gif`)
  }
})

test('设计系统导出可用的字号、圆角、阴影与边框 token', async () => {
  const cssFiles = (await filesUnder('dist/assets')).filter((file) => file.endsWith('.css'))
  const css = (await Promise.all(cssFiles.map((file) => readFile(file, 'utf8')))).join('\n')
  for (const token of ['--text-headline-md', '--text-body-md', '--text-label-sm', '--radius-control', '--radius-panel', '--shadow-floating', '--color-border-subtle']) {
    assert.match(css, new RegExp(`${token}:`), `缺少设计 token ${token}`)
  }
  for (const utility of ['.text-headline-md', '.text-body-md', '.text-label-sm']) {
    assert.ok(css.includes(utility), `缺少字号 utility ${utility}`)
  }
})
