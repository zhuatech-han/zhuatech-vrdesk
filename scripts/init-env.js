/* 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
// 为每个环境单独生成管理员口令和内部凭据，不覆盖已有环境。
const file = process.argv[2] || '.env'
const port = Number(process.env.WEB_PORT || 4334)
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('端口范围 1024–65535')
const content = ['ADMIN_PASSWORD', 'DATABASE_PASSWORD', 'MYSQL_ROOT_PASSWORD', 'ENGINE_SECRET']
  .map((k) => k + '=' + randomBytes(32).toString('hex'))
  .join('\n')
writeFileSync(file, content + '\nWEB_PORT=' + port + '\nCOOKIE_SECURE=false\n', {
  flag: 'wx',
  mode: 0o600,
})
console.log('已生成私有配置，请妥善保存并单独交付管理员口令。')
