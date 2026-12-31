/* 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
import { randomUUID } from 'node:crypto'

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' })
const dates = (now) => Array.from({ length: 7 }, (_, i) => calendar.format(now + i * 86400000))
const codes = [...'ABCD']
const people = (list) => list.reduce((n, t) => n + t.size, 0)
const active = (t) => t.status === 'waiting' || t.status === 'calling' || t.status === 'playing'
const guard = (ok, message) => {
  if (!ok) throw Error(message)
}
const line = (q, k, day, status = 'waiting') =>
  q.tickets.filter((t) => t.service === k && t.day === day && t.status === status)

/** 各项目独立叫号，共享每日总名额。知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
export function initial() {
  return {
    epoch: randomUUID(),
    revision: 0,
    tickets: [],
    gates: Object.fromEntries(
      codes.map((k) => [k, { open: true, seq: 0, blocked: {}, version: 0 }]),
    ),
  }
}

/** 仅校验本次请求的坐标，不把游客坐标写入快照或统计。知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
function locationCheck(fence, point) {
  if (!fence.radius) return
  const { lat, lng, accuracy } = point || {}
  guard(
    Number.isFinite(lat) &&
      Math.abs(lat) <= 90 &&
      Number.isFinite(lng) &&
      Math.abs(lng) <= 180 &&
      Number.isFinite(accuracy) &&
      accuracy >= 0,
    '请允许定位后取号',
  )
  guard(accuracy <= fence.radius, '定位精度不足，请重试或到现场取号')
  const rad = (d) => (d * Math.PI) / 180
  const h =
    Math.sin(rad(lat - fence.lat) / 2) ** 2 +
    Math.cos(rad(lat)) * Math.cos(rad(fence.lat)) * Math.sin(rad(lng - fence.lng) / 2) ** 2
  guard(
    12742000 * Math.asin(Math.sqrt(Math.min(1, h))) <= fence.radius,
    '超出取号范围，请到场馆附近重试',
  )
}

/** 跨日结束未核验的旧号；提前预约的号保留。知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
export function advance(q, now = Date.now()) {
  let changed = false
  const today = calendar.format(now)
  for (const t of q.tickets)
    if (t.day < today && t.status !== 'playing' && active(t)) {
      t.status = 'missed'
      t.end = now
      q.gates[t.service].version++
      changed = true
    }
  if (changed) q.revision++
  return changed
}

// 机位由叫号占用，结束后必须显式清洁。超时只影响提示。
function stations(q, k, cfg) {
  const slots = Array.from({ length: cfg.parallel[k] }, (_, i) => ({
    number: i + 1,
    status: 'idle',
  }))
  function reserve(number, data) {
    const slot = slots[number - 1]
    guard(slot?.status === 'idle', '机位仍在使用、待清洁或检修，不能减少机位')
    Object.assign(slot, data)
  }
  for (const [number, status] of Object.entries(q.gates[k].blocked)) reserve(number, { status })
  for (const { service, station, status, code, until } of q.tickets)
    if (service === k && ['playing', 'calling'].includes(status))
      reserve(station, { status, code, until })
  return slots
}

// 按最早可用机位依次安排前面的组，整组占用一个机位。
function estimate(slots, k, cfg, count, now, future) {
  const cycle = cfg.minutes[k] + cfg.cleaning
  const available = slots
    .filter((s) => s.status !== 'maintenance')
    .map((s) => {
      if (future || s.status === 'idle') return 0
      if (s.status === 'calling') return cycle
      return cfg.cleaning + (s.until ? Math.max(0, Math.ceil((s.until - now) / 60000)) : 0)
    })
  if (!available.length) return null
  for (let i = 0; i < count; i++) available[available.indexOf(Math.min(...available))] += cycle
  return Math.min(...available)
}

function quota(q, cfg, k, day, except) {
  const valid = q.tickets.filter((t) => t !== except && t.day === day && t.status !== 'cancelled')
  const left = Math.min(
    cfg.dailyLimit ? cfg.dailyLimit - people(valid) : Infinity,
    cfg.serviceLimits[k]
      ? cfg.serviceLimits[k] - people(valid.filter((t) => t.service === k))
      : Infinity,
  )
  return {
    quota: Number.isFinite(left) ? Math.max(0, left) : null,
    remaining: Math.max(0, Math.min(8, left)),
  }
}

/** 场馆锁内先核验名额和原号，再一次提交改签、叫号或体验。知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
export function change(q, body, owner, cfg, role, now = Date.now()) {
  const { op, id, desk } = body
  const days = dates(now),
    day = body.day ?? days[0]
  const t = q.tickets.find((x) => x.id === id)
  const own = ['cancel', 'rate', 'move'].includes(op)
  const online = op === 'take' || op === 'move'
  const issue = online || op === 'assist'
  guard(body.epoch === q.epoch, '队列已更新，请刷新')
  if (own) guard(owner && t?.owner === owner, '找不到本人号码')
  const k = online ? body.service : own ? t.service : desk
  guard(codes.includes(k), '请选择项目')
  const gate = q.gates[k]
  if (!own && !online) guard(role === 'admin' || role === k, '无权操作该项目')
  if (issue || ['next', 'serve', 'finish', 'clean', 'maintenance', 'restore'].includes(op))
    guard(body.siteVersion === cfg.version, '场馆设置已变更，请重新核对')
  if (issue) {
    const old = op === 'move' ? t : null
    if (old) {
      guard(old.status === 'waiting', '已叫号或已结束，无法改签')
      guard(old.service !== k || old.day !== day, '请更改项目或日期')
    }
    guard(days.includes(day), '请选择七天内的日期')
    guard(gate.open, '项目已暂停')
    if (day === days[0])
      guard(
        stations(q, k, cfg).some((s) => s.status !== 'maintenance'),
        '项目机位全部检修中',
      )
    const size = old ? old.size : body.size
    guard(Number.isInteger(size) && size >= 1 && size <= 8, '请核对同行人数')
    if (online) {
      guard(owner && body.agreed === true, '请先阅读排队须知')
      locationCheck(cfg.fence, body.point)
      guard(
        !q.tickets.some((x) => x !== old && x.owner === owner && active(x)),
        '已有排队号码，请查看进度',
      )
    } else {
      guard(body.version === gate.version, '队列已变化，请重新确认')
      guard(day === days[0], '现场仅取当日号')
    }
    guard(quota(q, cfg, k, day, old).remaining >= size, '当日剩余名额不足')
    const code = k + String(++gate.seq).padStart(3, '0')
    if (old) {
      Object.assign(old, { status: 'cancelled', end: now, replacedBy: code })
      if (old.service !== k) q.gates[old.service].version++
    }
    q.tickets.push({
      id: randomUUID(),
      service: k,
      owner: online ? owner : null,
      day,
      at: now,
      code,
      size,
      waitFrom: Math.max(now, Date.parse(day + 'T00:00:00+08:00')),
      status: 'waiting',
      calls: 0,
    })
  } else if (op === 'cancel') {
    guard(t.status === 'waiting', '当前状态不能取消')
    t.status = 'cancelled'
    t.end = now
  } else if (op === 'rate') {
    guard(
      t.status === 'done' &&
        !t.rating &&
        Number.isInteger(body.rating) &&
        body.rating >= 1 &&
        body.rating <= 5,
      '无法提交评分',
    )
    t.rating = body.rating
  } else {
    guard(body.version === gate.version, '队列已更新，请重新核对')
    if (op === 'pause' || op === 'resume') {
      guard(gate.open === (op === 'pause'), '项目状态已变更')
      gate.open = op === 'resume'
    } else if (op === 'next') {
      guard(gate.open, '项目已暂停')
      const slot = stations(q, k, cfg).find((s) => s.status === 'idle')
      guard(slot, '暂无空闲机位')
      guard(t && t === line(q, k, days[0])[0], '队首已更新')
      Object.assign(t, {
        desk: k,
        station: slot.number,
        status: 'calling',
        called: now,
        firstCalled: now,
        calls: 1,
      })
    } else if (op === 'finish') {
      guard(t && t.service === k && t.status === 'playing', '该号码未在体验中')
      Object.assign(t, { status: 'done', end: now })
      gate.blocked[t.station] = 'cleaning'
    } else if (['clean', 'maintenance', 'restore'].includes(op)) {
      const slot = stations(q, k, cfg).find((s) => s.number === body.station)
      guard(
        slot &&
          slot.status === { clean: 'cleaning', maintenance: 'idle', restore: 'maintenance' }[op],
        '机位状态已变更',
      )
      if (op === 'maintenance') gate.blocked[slot.number] = 'maintenance'
      else delete gate.blocked[slot.number]
    } else {
      guard(
        t && t.day === days[0] && t.service === k && t.status === 'calling',
        '请重新核对体验状态',
      )
      guard(gate.open, '项目已暂停')
      if (op === 'missed') Object.assign(t, { status: 'missed', end: now })
      else if (op === 'serve')
        Object.assign(t, { status: 'playing', started: now, until: now + cfg.minutes[k] * 60000 })
      else if (op === 'recall') {
        t.called = now
        t.calls++
      } else throw Error('不支持的操作')
    }
  }
  q.revision++
  if (op !== 'rate') gate.version++
  return q
}

/** 公开进度只含号码、汇总和均分；后台名单按所属项目隔离。知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
export function snapshot(q, owner, role, cfg, now = Date.now()) {
  const days = dates(now),
    gates = {}
  for (const k of codes) {
    const g = q.gates[k],
      current = line(q, k, days[0], 'calling')
    const staff = role === 'admin' || role === k
    const ratings = q.tickets.filter((t) => t.service === k && t.rating)
    const slots = stations(q, k, cfg)
    const schedule = days.map((day) => {
      const list = line(q, k, day)
      return {
        day,
        eta: estimate(slots, k, cfg, list.length, now, day !== days[0]),
        groups: list.length,
        people: people(list),
        ...quota(q, cfg, k, day),
      }
    })
    const next = line(q, k, days[0])[0]
    gates[k] = {
      open: g.open,
      version: g.version,
      schedule,
      reviews: ratings.length,
      score: ratings.length
        ? (ratings.reduce((a, t) => a + t.rating, 0) / ratings.length).toFixed(1)
        : null,
      stations: slots,
      current: current.map(({ code, calls, called, station }) => ({
        code,
        calls,
        called,
        station,
      })),
      next: staff && next && g.open && slots.some((s) => s.status === 'idle') ? [next.id] : [],
    }
  }
  const tickets = []
  for (const { owner: key, ...t } of q.tickets) {
    const mine = !!owner && key === owner
    if (!mine && role !== 'admin' && role !== t.service) continue
    if (mine && t.status === 'waiting') {
      const list = line(q, t.service, t.day)
      t.groupsAhead = list.findIndex((x) => x.id === t.id)
      t.eta = estimate(
        gates[t.service].stations,
        t.service,
        cfg,
        t.groupsAhead,
        now,
        t.day !== days[0],
      )
      t.ahead = people(list.slice(0, t.groupsAhead))
    }
    tickets.push({ ...t, mine })
  }
  return {
    serverNow: now,
    epoch: q.epoch,
    revision: q.revision,
    site: cfg,
    dates: days,
    gates,
    tickets,
    role,
  }
}
