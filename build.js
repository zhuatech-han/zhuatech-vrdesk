// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const path = 'vendor/aliyun-wind.css'
for (const [file, expected] of Object.entries({
  [path]: '242e01fd23b5b7c93659bf45ae0595ab4961af16ad4673e29f436215d83b0e21',
  'public/fonts/aliyun-wind.woff2': 'c874f7cd3f3afa1298da79e92174957e3de5d883d5b2ea0969f1a76babf7769e',
  'public/fonts/aliyun-wind-icons.woff2':
    'bb783e1d6743cde45793129d670804ef0ba1177fcba22dc2688d34bfc240be0c',
}))
  assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), expected, file)
// Equivalent to the reference Vite preprocessor, for our native Node server.
const css = readFileSync(path, 'utf8')
  .replace(/@font-face\s*\{[^}]*\}/g, (block) => {
    const family = block.match(/font-family: (WindIcon|NextIcon)/)?.[1]
    if (!family) return ''
    const suffix = family === 'WindIcon' ? '-icons' : ''
    return (
      '@font-face{font-family:' +
      family +
      ';src:url(/fonts/aliyun-wind' +
      suffix +
      '.woff2) format("woff2");font-display:swap;}'
    )
  })
  .replace(/font-family:\s*Roboto,/g, 'font-family: -apple-system, BlinkMacSystemFont,')
assert.doesNotMatch(css, /url\([^)]*(?:alicdn\.com|https?:|\/\/)/i)
assert.match(readFileSync('frontend/index.html', 'utf8'), /wind\.css/)
writeFileSync('public/wind.css', css)
console.log('Wind 主题与字体哈希、主题入口、离线资源检查通过')
