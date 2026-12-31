/* 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
import { createServer } from 'node:http'
import { initial, advance, change, snapshot } from './queue.js'
import { validateSite, loadSite } from './config.js'
const secret = process.env.ENGINE_SECRET
if (!secret || secret.length < 32) throw Error('缺少内部认证配置')
const defaults = loadSite()
// Spring 持有数据库事务。规则服务不保存任何跨请求状态。
createServer(async (req, res) => {
  const reply = (obj, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(obj))
  }
  if (req.url === '/health') return reply({ ok: true })
  if (req.method !== 'POST' || req.headers['x-engine'] !== secret) return reply({}, 403)
  try {
    let raw = ''
    req.setEncoding('utf8')
    for await (const piece of req) {
      raw += piece
      if (raw.length > 64 * 1024 * 1024) return reply({}, 413)
    }
    const { doc, config, owner, role, body, tick, seed } = JSON.parse(raw)
    const cfg = config ? validateSite(JSON.parse(config)) : defaults
    const q = doc ? JSON.parse(doc) : initial()
    const now = Date.now()
    if (tick && !advance(q, now)) return reply({ changed: false })
    if (body) {
      advance(q, now)
      change(q, body, owner, cfg, role, now)
    }
    const changed = !doc || !!body || tick || seed
    const state = tick ? undefined : snapshot(q, owner, role, cfg, now)
    const result = { changed, state }
    if (changed)
      Object.assign(result, {
        doc: JSON.stringify(q),
        schedule: q.tickets.some((t) => ['waiting', 'calling'].includes(t.status)),
        tickets: q.tickets.map(
          ({
            id,
            code,
            service,
            day,
            status,
            desk,
            at,
            firstCalled,
            started,
            end,
            rating,
            calls,
            size,
            waitFrom,
            station,
            until,
          }) => ({
            id,
            code,
            service,
            day,
            status,
            desk,
            at,
            firstCalled,
            started,
            end,
            rating,
            calls,
            size,
            waitFrom,
            station,
            until,
          }),
        ),
      })
    reply(result)
  } catch (e) {
    reply(
      { error: e instanceof TypeError || e instanceof SyntaxError ? '请检查输入参数' : e.message },
      409,
    )
  }
}).listen(8081, '0.0.0.0')
