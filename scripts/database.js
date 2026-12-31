/* 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, openSync, closeSync, statSync } from 'node:fs'
import assert from 'node:assert/strict'

const [operation, file] = process.argv.slice(2)
const run = (cmd, input, output) => {
  const r = spawnSync(
    'docker',
    ['compose', 'exec', '-T', 'mysql', 'sh', '-ec', 'export MYSQL_PWD="$MYSQL_PASSWORD"; ' + cmd],
    {
      input,
      stdio: [input === undefined ? 'ignore' : 'pipe', output ?? 'pipe', 'inherit'],
      encoding: 'utf8',
    },
  )
  if (r.status !== 0) throw Error('数据库命令失败')
  return r.stdout?.trim()
}
const sql = (s) => run('mysql -N -B -uvrdesk zhuatech_vrdesk', s)
const digest = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
process.umask(0o077)
if (operation === 'backup') {
  mkdirSync('backups', { recursive: true, mode: 0o700 })
  const name = 'backups/vrdesk-' + Date.now() + '.sql'
  const fd = openSync(name, 'wx', 0o600)
  try {
    run(
      'mysqldump -uvrdesk --no-tablespaces --single-transaction --skip-lock-tables --set-gtid-purged=OFF zhuatech_vrdesk',
      undefined,
      fd,
    )
  } finally {
    closeSync(fd)
  }
  assert(statSync(name).size > 100)
  writeFileSync(name + '.sha256', digest(name) + '\n', { flag: 'wx' })
  console.log(name)
} else if (operation === 'restore-new') {
  // 只接受离线、全新且完全空白的目标库。校验文件与备份分开保存。
  assert.equal(
    sql('SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()'),
    '0',
    '仅可恢复到全新数据库',
  )
  assert.equal(digest(file), readFileSync(file + '.sha256', 'utf8').trim(), '备份校验失败')
  run('mysql -uvrdesk zhuatech_vrdesk', readFileSync(file))
  console.log('已恢复号票数', sql('SELECT COUNT(*) FROM q_ticket'))
} else throw Error('请指定 backup 或 restore-new')
