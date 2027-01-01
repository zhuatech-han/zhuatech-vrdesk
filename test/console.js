/* 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { parseEnv } from 'node:util'
// 仅用于独立测试库，使用与企业回归相同的本地配置。
const env = parseEnv(readFileSync(process.env.QUEUE_TEST_ENV, 'utf8'))
const base = 'http://127.0.0.1:' + Number(env.WEB_PORT)
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'msedge' })
const path = 'review/console/'
mkdirSync(path, { recursive: true })
try {
  const p = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(6500)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (r.resourceType() === 'font') assert.equal(new URL(r.url()).origin, base)
  })
  const get = (sel) => p.locator(sel)
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  const post = async (url, data) => {
    const r = await p.request.post(base + '/api/' + url, { headers: { 'X-Queue': '1' }, data })
    assert.equal(r.status(), 200, url + ' ' + r.status())
  }
  const endpoint = '/api/directory/page?kind='
  assert.equal((await p.request.get(base + endpoint + 'accounts')).status(), 403)
  await post('login', { login: 'admin', password: env.ADMIN_PASSWORD })
  const directory = await (await p.request.get(base + '/api/directory')).json()
  const desk = directory.accounts.find((r) => r.login === 'admin').desk
  const login = 'ui.staff'
  if (!directory.accounts.some((r) => r.login === login)) {
    await post('directory', {
      kind: 'accounts',
      key: login,
      title: '沈宁',
      enabled: true,
      org: 1,
      role: 2,
      desk,
      password: randomBytes(24).toString('hex'),
    })
  }
  for (let i = 1; i <= 11; i++) {
    const title = '现场服务组' + String(i).padStart(2, '0')
    if (!directory.orgs.some((r) => r.title === title))
      await post('directory', { kind: 'orgs', title })
  }
  const result = await (
    await p.request.get(
      base + endpoint + 'orgs&keyword=' + encodeURIComponent('现场服务组') + '&page=2&sort=title',
    )
  ).json()
  assert.equal(result.total, 11)
  assert.equal(result.rows.length, 1)
  assert.equal(result.rows[0].title, '现场服务组11')
  await p.goto(base + '/admin.html')
  await get('.metrics').waitFor()
  const ready = () =>
    get('.results[aria-busy=false] tbody tr').first().waitFor({ state: 'attached' })
  const menu = async (code) => {
    if (await get('.menu-toggle').isVisible()) await click('导航菜单')
    await get('[data-menu=' + code + ']').click()
    await get('[data-menu=' + code + '].active:not(:disabled)').waitFor({ state: 'attached' })
    await ready()
  }
  await menu('orgs')
  const query = get('.filters input')
  await query.fill('现场服务组')
  await query.press('Enter')
  await ready()
  await query.fill('待查询')
  await click('下一页')
  await ready()
  assert.equal(await get('.pager [aria-current=page]').innerText(), '2 / 2')
  await click('现场服务组11')
  await click('关闭详情')
  assert.equal(await query.inputValue(), '待查询')
  assert.equal(await get('tbody tr').count(), 1)
  await click('查询')
  await get('.empty').waitFor()
  await click('重置条件')
  await ready()
  await menu('accounts')
  const shot = async (name) => {
    await p.evaluate(() => document.fonts.ready)
    await p.mouse.move(0, 0)
    await p.screenshot({ path: path + name + '.png' })
  }
  const measure = async (sel, key, expected) =>
    assert.equal(
      await get(sel)
        .first()
        .evaluate((el, k) => getComputedStyle(el)[k], key),
      expected,
      sel + ' ' + key,
    )
  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
    [721, 800],
    [720, 800],
    [421, 800],
    [420, 800],
    [390, 844],
    [360, 800],
  ]) {
    await p.setViewportSize({ width, height })
    const mobile = width <= 720
    assert.equal(await get('.sidebar').isVisible(), !mobile)
    assert.equal(await get('.brand span').isVisible(), width > 420)
    assert.equal(await get('.mobile-record-list').isVisible(), mobile)
    assert.equal(await get('.desktop-record-table').isVisible(), !mobile)
    if (mobile) {
      await menu('orgs')
      await menu('accounts')
      await menu('accounts')
      assert(await get('.heading .primary').isEnabled())
    }
    assert(!(await get('.sidebar').isVisible()) === mobile)
    await measure('.topbar', 'height', '50px')
    await measure('.topbar', 'position', 'fixed')
    await measure('.sidebar', 'width', '180px')
    await measure('.workspace', 'paddingTop', '66px')
    await measure('h1', 'fontSize', mobile ? '16px' : '18px')
    await measure('.filters button.primary', 'height', '32px')
    await measure('.filters button.primary', 'backgroundColor', 'rgb(0, 112, 204)')
    await measure('.record-status-dot', 'width', '6px')
    await measure('.record-status', 'gap', '6px')
    await measure('body', 'fontSize', '12px')
    await measure('th', 'position', 'sticky')
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    if (![1440, 1366, 390, 360].includes(width)) continue
    await shot('accounts-' + width)
    const row = get(mobile ? 'article' : 'tbody tr').filter({ hasText: login })
    await row.locator('.name').click()
    await get('.record-drawer[open]').waitFor()
    await measure('.record-drawer', 'width', Math.min(width, 800) + 'px')
    await measure('.close', 'width', '36px')
    await shot('detail-' + width)
    await get('.action-bar button').click()
    await get('.editor[open]').waitFor()
    assert(
      await get('.editor').evaluate(
        (el) => el.clientWidth <= innerWidth * 0.95 + 1 && el.scrollWidth <= el.clientWidth,
      ),
    )
    await shot('edit-' + width)
    const title = get('.editor').getByLabel('名称')
    await title.fill('姓名<')
    await click('保存')
    await get('.editor [role=alert]').waitFor()
    assert.equal(await title.inputValue(), '姓名<')
    await p.keyboard.press('Escape')
    await get('.editor').waitFor({ state: 'hidden' })
    assert(await get('.record-drawer').isVisible())
    await get('.action-bar button').click()
    const changed = [1440, 390].includes(width) ? '沈宁华' : '沈宁'
    await title.fill(changed)
    let writes = 0
    const count = (r) => {
      if (r.url().endsWith('/directory') && r.method() === 'POST') writes++
    }
    p.on('request', count)
    await get('.editor .primary').evaluate((b) => {
      b.click()
      b.click()
    })
    await row.getByText(changed, { exact: true }).waitFor()
    p.off('request', count)
    assert.equal(writes, 1)
    assert.equal(await get('dialog[open]').count(), 0)
    console.log('通过', width, height)
  }
  await p.route('**/directory/page?*', (r) => r.abort(), { times: 1 })
  await click('查询')
  await click('重试')
  await ready()
  await post('logout', {})
  assert.equal((await p.request.get(base + endpoint + 'accounts')).status(), 403)
  assert.deepEqual(errors, [])
  console.log(
    '通过 8 档布局、服务端分页、草稿与查询、重试、越权、同一账号查看和编辑、失败保留与防重复提交',
  )
} finally {
  await browser.close()
}
