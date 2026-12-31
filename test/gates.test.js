/* 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, advance, snapshot, change } from '../queue.js'
import { loadSite, validateSite } from '../config.js'

const now = Date.parse('2026-12-31T15:59:59Z')
function setup() {
  const q = initial(),
    cfg = loadSite()
  const view = (owner = 'one', role = 'guest') => snapshot(q, owner, role, cfg, now)
  function act(op, fields = {}, owner = 'one', role = 'admin') {
    const body = {
      op,
      desk: 'A',
      service: 'A',
      size: 2,
      agreed: true,
      epoch: q.epoch,
      siteVersion: cfg.version,
      version: q.gates[fields.desk || 'A'].version,
      ...fields,
    }
    change(q, body, owner, cfg, role, now)
    return q.tickets.at(-1)
  }
  const first = () => act('take')
  const call = () => {
    const { id } = first()
    act('next', { id })
    return id
  }
  return { q, cfg, view, act, first, call }
}
test('上海时区七天跨年', () => {
  const { view } = setup()
  assert.equal(view().dates.length, 7)
  assert.equal(view().dates.at(-1), '2027-01-06')
})
test('须知、人数、日期和站点版本', () => {
  const { act } = setup()
  for (const bad of [
    { agreed: false },
    { size: 1.2 },
    { size: 9 },
    { size: 0 },
    { day: '2027-01-07' },
    { siteVersion: 2 },
    { epoch: 'old' },
  ])
    assert.throws(() => act('take', bad))
})
test('同一访客不能持有两个有效号', () => {
  const { first, act } = setup()
  first()
  assert.throws(() => act('take', { service: 'B' }), /已有/)
})
test('取消释放名额', () => {
  const { first, act, cfg, view } = setup()
  cfg.dailyLimit = 2
  const { id } = first()
  assert.equal(view().gates.B.schedule[0].remaining, 0)
  act('cancel', { id })
  assert.equal(view().gates.B.schedule[0].remaining, 2)
})
test('同日改签不重复占用总额，人数不变', () => {
  const { cfg, act, first, view } = setup()
  cfg.dailyLimit = 2
  const t = first()
  const next = act('move', { id: t.id, service: 'B', size: 7 })
  assert.equal(next.size, 2)
  assert.equal(t.replacedBy, next.code)
  assert.equal(view().gates.B.schedule[0].people, 2)
})
test('改签失败原号和版本不变', () => {
  const { q, first, act, cfg } = setup()
  cfg.serviceLimits.B = 1
  const { id } = first()
  const before = structuredClone(q)
  assert.throws(() => act('move', { id, service: 'B' }), /不足/)
  assert.deepEqual(before, q)
})
test('改期从新队尾开始，等待从到访日开始计算', () => {
  const { act, first, view } = setup()
  const { id } = first(),
    day = view().dates[1]
  act('take', { day }, 'other')
  const t = act('move', { id, day })
  assert.equal(t.waitFrom, now + 1000)
  assert.equal(view().tickets.at(-1).ahead, 2)
})
test('禁止代改签和代撤号', () => {
  const { first, act } = setup()
  const { id } = first()
  for (const op of ['move', 'cancel'])
    assert.throws(() => act(op, { id, service: 'B' }, 'spy'), /本人/)
})
test('未来号不能提前叫，现场只取当天号', () => {
  const { view, act } = setup()
  const day = view().dates[1]
  const { id } = act('take', { day })
  assert.throws(() => act('next', { id }))
  assert.throws(() => act('assist', { day }))
})
test('拒绝越过队首或跨体验区', () => {
  const { act, first } = setup()
  const { id } = first()
  const last = act('assist')
  assert.throws(() => act('next', { id: last.id }))
  assert.throws(() => act('next', { id }, '', 'B'))
  act('next', { id })
  assert.throws(() => act('serve', { desk: 'B', id }))
})
test('同时叫号上限及体验后补位', () => {
  const { act, call, cfg, view } = setup()
  cfg.parallel.A = 1
  const id = call(),
    tail = act('assist')
  assert.deepEqual(view('', 'admin').gates.A.next, [])
  assert.throws(() => act('next', { id: tail.id }))
  act('serve', { id })
  assert.throws(() => act('next', { id: tail.id }))
  act('finish', { id })
  assert.throws(() => act('next', { id: tail.id }))
  act('clean', { station: 1 })
  act('next', { id: tail.id })
  assert.equal(tail.status, 'calling')
})
test('重呼使旧过号确认失效', () => {
  const { act, call, q } = setup()
  const id = call(),
    version = q.gates.A.version
  act('recall', { id })
  assert.throws(() => act('missed', { id, version }))
  act('missed', { id })
  assert.throws(() => act('serve', { id }))
})
test('暂停保号，恢复后体验，禁止重复核验', () => {
  const { act, call } = setup()
  const id = call()
  act('pause')
  for (const op of ['move', 'serve', 'recall', 'missed', 'assist'])
    assert.throws(() => act(op, { id }))
  act('resume')
  act('serve', { id })
  assert.throws(() => act('serve', { id }))
})
test('叫号先于改签时已叫号不可撤销', () => {
  const { act, call } = setup()
  const id = call()
  assert.throws(() => act('move', { id, service: 'B' }), /已叫号/)
  assert.throws(() => act('cancel', { id }))
})
test('只公开号码与聚合评价', () => {
  const { view, act, call } = setup()
  const id = call()
  assert(!JSON.stringify(view('other')).includes(id))
  act('serve', { id })
  assert.throws(() => act('rate', { id, rating: 4 }))
  act('finish', { id })
  act('rate', { id, rating: 4 })
  assert.throws(() => act('rate', { id, rating: 5 }))
  assert.equal(view('other').gates.A.score, '4.0')
})
test('跨日清理待核验和等候，保留未来预约', () => {
  const { q, act, view, call } = setup()
  call()
  act('assist')
  act('take', { day: view().dates[1] }, 'other')
  assert(advance(q, now + 1000))
  assert.deepEqual(
    q.tickets.map((t) => t.status),
    ['missed', 'missed', 'waiting'],
  )
  assert(!advance(q, now + 1000))
})
test('启用范围后校验坐标、距离和精度且不存位置', () => {
  const { cfg, act, q } = setup()
  cfg.fence = { lat: 30, lng: 120, radius: 200 }
  const ok = { lat: 30.00011, lng: 120, accuracy: 20 }
  for (const point of [null, {}, { ...ok, lat: 31 }, { ...ok, accuracy: 201 }, { ...ok, lat: 99 }])
    assert.throws(() => act('take', { point }))
  act('take', { point: ok })
  assert(!JSON.stringify(q).includes('30.00011'))
  act('assist')
})
test('拒绝错误的项目上限与坐标', () => {
  const { cfg } = setup()
  for (const value of [0, 7, 1.1])
    assert.throws(() => validateSite({ ...cfg, parallel: { ...cfg.parallel, A: value } }))
  assert.throws(() => validateSite({ ...cfg, fence: { lat: 0, lng: 200, radius: 500 } }))
})

test('超时、跨日和暂停均不会擅自释放机位', () => {
  const { q, act, call, cfg } = setup()
  const id = call()
  act('serve', { id })
  const until = now + cfg.minutes.A * 60000
  cfg.minutes.A = 4
  act('pause')
  advance(q, until + 1000)
  const slot = snapshot(q, '', 'guest', cfg, until + 1000).gates.A.stations[0]
  assert.deepEqual(slot, { number: 1, status: 'playing', code: 'A001', until })
  assert.throws(() => act('missed', { id }))
  act('finish', { id })
  assert.throws(() => act('finish', { id }))
  act('clean', { station: 1 })
  assert.throws(() => act('clean', { station: 1 }))
})
test('检修机位不分号，故障解除后按顺序恢复', () => {
  const { view, act, first, cfg } = setup()
  cfg.parallel.A = 1
  const { id } = first()
  act('maintenance', { station: 1 })
  assert.throws(() => act('take', {}, 'two'), /检修/)
  assert.throws(() => act('assist'), /检修/)
  act('take', { day: view().dates[1] }, 'two')
  assert.throws(
    () => act('move', { id: view('two').tickets[0].id, day: view().dates[0] }, 'two'),
    /检修/,
  )
  assert.equal(view().tickets[0].eta, null)
  assert.throws(() => act('next', { id }))
  assert.throws(() => act('clean', { station: 1 }))
  assert.throws(() => act('restore', { station: 1, siteVersion: 0 }))
  act('restore', { station: 1 })
  act('next', { id })
  assert.throws(() => act('maintenance', { station: 1 }))
})
test('占用中的高号机位不可裁掉，空闲时可缩减', () => {
  const { view, act, cfg } = setup()
  act('maintenance', { station: 3 })
  cfg.parallel.A = 2
  assert.throws(() => view())
  cfg.parallel.A = 3
  act('restore', { station: 3 })
  cfg.parallel.A = 2
  assert.equal(view().gates.A.stations.length, 2)
})
test('等待估算按最早空闲时间计入清洁和前方组数', () => {
  const { act, call, view, cfg, q } = setup()
  cfg.parallel.A = 2
  const id = call()
  act('serve', { id })
  act('assist')
  act('take', {}, 'two')
  assert.equal(view('two').tickets[0].eta, 17)
  assert.equal(snapshot(q, 'two', 'guest', cfg, now + 500).tickets[0].eta, 17)
  act('finish', { id })
  assert.equal(view('two').tickets[0].eta, 2)
  act('clean', { station: 1 })
  assert.equal(view('two').tickets[0].eta, 0)
})
test('体验中禁止重复排队、跨项目结束和越权清洁', () => {
  const { act, call } = setup()
  const id = call()
  act('serve', { id })
  assert.throws(() => act('take', { service: 'B' }))
  assert.throws(() => act('finish', { id, desk: 'B' }))
  act('finish', { id })
  assert.throws(() => act('clean', { station: 1 }, '', 'B'))
})
test('清洁设置和机位编号边界', () => {
  const { cfg, act } = setup()
  for (const cleaning of [0, 1.5, 31, '2', null])
    assert.throws(() => validateSite({ ...cfg, cleaning }))
  for (const station of [0, 4, '1', null]) assert.throws(() => act('maintenance', { station }))
})
