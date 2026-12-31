// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import { readFileSync } from 'node:fs'

/** 读取当前实例的场馆配置。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function loadSite() {
  const cfg = JSON.parse(readFileSync(process.env.QUEUE_SITE || 'site.json', 'utf8'))
  return validateSite(cfg)
}
/** 校验项目、限额及可显示的场馆信息。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function validateSite(cfg) {
  const plain = (s, len = 80) =>
    typeof s === 'string' && s.length <= len && !/[<>&"'\x00-\x1f]/.test(s)
  const limit = (n) => Number.isInteger(n) && n >= 0 && n <= 99999
  if (
    ![
      'vrTabs',
      'vrList',
      'vrGroups',
      'vrHome',
      'direct',
      'status',
      'list',
      'tabs',
      'fold',
      'sections',
      'home',
      'hub',
      'cover',
    ].includes(cfg.layout) ||
    !['blue', 'green', 'plum', 'brown'].includes(cfg.theme) ||
    !plain(cfg.notice, 160) ||
    !cfg.notice.trim() ||
    !limit(cfg.version) ||
    !plain(cfg.name, 24) ||
    !cfg.name.trim() ||
    !plain(cfg.address) ||
    !plain(cfg.hours) ||
    !plain(cfg.phone, 30) ||
    !/^[+\d ()-]*$/.test(cfg.phone) ||
    !Array.isArray(cfg.groups) ||
    cfg.groups.length !== 2 ||
    !cfg.groups.every((g) => plain(g, 12) && g.trim()) ||
    !Number.isInteger(cfg.cleaning) ||
    cfg.cleaning < 1 ||
    cfg.cleaning > 30 ||
    !limit(cfg.dailyLimit) ||
    Object.keys(cfg.services).sort().join('') !== 'ABCD'
  )
    throw Error('请检查 site.json 的场馆名称、联系方式、分组、清洁分钟数和总名额')
  const { lat, lng, radius } = cfg.fence || {}
  if (
    !Number.isFinite(lat) ||
    Math.abs(lat) > 90 ||
    !Number.isFinite(lng) ||
    Math.abs(lng) > 180 ||
    !limit(radius) ||
    (radius && (radius < 50 || radius > 20000))
  )
    throw Error('请检查场馆中心坐标和取号范围（0 或 50–20000 米）')
  const services = {},
    intro = {},
    serviceLimits = {}
  for (const k of 'ABCD') {
    if (
      !plain(cfg.services[k], 12) ||
      !cfg.services[k].trim() ||
      !plain(cfg.intro[k], 240) ||
      !limit(cfg.serviceLimits[k]) ||
      !limit(cfg.parallel[k]) ||
      cfg.parallel[k] < 1 ||
      cfg.parallel[k] > 6 ||
      !limit(cfg.minutes[k]) ||
      cfg.minutes[k] < 1 ||
      cfg.minutes[k] > 120
    )
      throw Error('请检查项目 ' + k + ' 的名称、介绍和限额')
    services[k] = cfg.services[k]
    intro[k] = cfg.intro[k]
    serviceLimits[k] = cfg.serviceLimits[k]
  }
  if (
    !Array.isArray(cfg.news) ||
    cfg.news.length > 2 ||
    !cfg.news.every(
      (a) => Array.isArray(a) && a.length === 2 && plain(a[0], 40) && plain(a[1], 400),
    )
  )
    throw Error('请检查 site.json 的公告')
  const { name, groups, phone, hours, address, news, dailyLimit } = cfg
  return {
    name,
    services,
    intro,
    serviceLimits,
    groups,
    phone,
    hours,
    address,
    dailyLimit,
    layout: cfg.layout,
    cleaning: cfg.cleaning,
    news,
    fence: { lat, lng, radius },
    parallel: Object.fromEntries([...'ABCD'].map((k) => [k, cfg.parallel[k]])),
    minutes: Object.fromEntries([...'ABCD'].map((k) => [k, cfg.minutes[k]])),
    theme: cfg.theme,
    notice: cfg.notice,
    version: cfg.version,
  }
}
