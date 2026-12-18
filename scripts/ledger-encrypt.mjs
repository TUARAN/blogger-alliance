import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import readline from 'node:readline'
import { encryptSettlement, isValidEnvelope } from './lib/settlementEnvelope.mjs'
import { OPS_SUMMARIES_DIR } from './lib/ledgerOpsSummaries.mjs'

/**
 * owner 本地录入结算，使用站长口令生成 AES-256-GCM v3 信封。
 * 口令只存在于进程内存或环境变量，金额只存在于进程内存和已忽略的批量中转文件。
 */

const DEALS_DIR = path.resolve(process.cwd(), 'data/ledger/deals')

function getArg(flag) {
  const exact = process.argv.find((arg) => arg.startsWith(`${flag}=`))
  if (exact) return exact.slice(flag.length + 1)
  const index = process.argv.indexOf(flag)
  if (index >= 0 && process.argv[index + 1] && !process.argv[index + 1].startsWith('--')) {
    return process.argv[index + 1]
  }
  return undefined
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close()
      resolve(answer)
    })
  })
}

function askMasked(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  const output = rl.output
  rl._writeToOutput = (value) => {
    if (value.includes('\n') || value.includes(question)) output.write(value)
    else output.write('*')
  }
  return new Promise((resolve) => rl.question(question, (answer) => {
    rl.close()
    process.stdout.write('\n')
    resolve(answer)
  }))
}

async function readDealFile(dealId) {
  const filePath = path.join(DEALS_DIR, `${dealId}.json`)
  try {
    return { filePath, deal: JSON.parse(await fs.readFile(filePath, 'utf8')) }
  } catch (error) {
    if (error?.code === 'ENOENT') {
      throw new Error(`找不到合作文件：${path.relative(process.cwd(), filePath)}`)
    }
    throw error
  }
}

async function writeSettlement(dealId, envelope) {
  const { filePath, deal } = await readDealFile(dealId)
  deal.settlement = envelope
  await fs.writeFile(filePath, `${JSON.stringify(deal, null, 2)}\n`, 'utf8')
  return path.relative(process.cwd(), filePath)
}

async function writeSummarySettlement(summaryId, envelope) {
  const filePath = path.join(OPS_SUMMARIES_DIR, `${summaryId}.json`)
  let summary
  try {
    summary = JSON.parse(await fs.readFile(filePath, 'utf8'))
  } catch (error) {
    if (error?.code === 'ENOENT') {
      throw new Error(`找不到运营支撑总结：${path.relative(process.cwd(), filePath)}`)
    }
    throw error
  }
  if (summary.id !== summaryId) throw new Error(`运营支撑总结编码不匹配：${summaryId}`)
  summary.settlement = envelope
  await fs.writeFile(filePath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8')
  return path.relative(process.cwd(), filePath)
}

function encryptAndCheck(payload, passphrase) {
  const envelope = encryptSettlement(payload, passphrase)
  if (!isValidEnvelope(envelope)) throw new Error('加密自检失败：生成的 v3 信封无效')
  return envelope
}

async function runBatch(batchPath, passphrase) {
  const raw = await fs.readFile(path.resolve(process.cwd(), batchPath), 'utf8')
  const worksheet = JSON.parse(raw)
  const ids = Object.keys(worksheet)
  if (ids.length === 0) {
    console.log('工作表为空，无需加密。')
    return
  }

  let encryptedCount = 0
  for (const id of ids) {
    const payload = Object.fromEntries(
      Object.entries(worksheet[id] || {}).filter(([, value]) => value !== undefined && value !== '')
    )
    if (Object.keys(payload).length === 0) continue
    const rel = await writeSettlement(id, encryptAndCheck(payload, passphrase))
    encryptedCount += 1
    console.log(`✓ ${id} → ${rel}`)
  }
  console.log(`\n已用站长口令加密 ${encryptedCount} 条结算。务必删除明文工作表。`)
}

async function main() {
  const dealId = getArg('--deal')
  const batchPath = getArg('--batch')
  const summaryId = getArg('--summary')
  const payloadPath = getArg('--payload')
  const passphrase = process.env.LEDGER_PASSPHRASE || await askMasked('站长口令（仅本次加密，不回显）：')
  if (!passphrase) throw new Error('站长口令不能为空')

  if (batchPath) return runBatch(batchPath, passphrase)

  if (summaryId) {
    if (!payloadPath) throw new Error('运营支撑总结加密必须同时指定 --payload=<本地明文中转文件>')
    const resolvedPayloadPath = path.resolve(process.cwd(), payloadPath)
    const payload = JSON.parse(await fs.readFile(resolvedPayloadPath, 'utf8'))
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('运营支撑总结明文必须是 JSON 对象')
    }
    const rel = await writeSummarySettlement(summaryId, encryptAndCheck(payload, passphrase))
    await fs.rm(resolvedPayloadPath, { force: true })
    console.log(`已用站长口令写入 ${rel}，明文中转文件已删除。`)
    return
  }

  let payload = {
    forward: getArg('--forward'),
    backward: getArg('--backward'),
    opsSupport: getArg('--opsSupport'),
    detail: getArg('--detail')
  }
  if (Object.values(payload).every((value) => value === undefined)) {
    payload = {
      forward: await ask('前向结算金额（可空）：'),
      backward: await ask('后向结算金额（可空）：'),
      opsSupport: await ask('运营支撑结算金额（可空）：'),
      detail: await ask('结算详情备注（可空）：')
    }
  }
  payload = Object.fromEntries(
    Object.entries(payload).filter(([, value]) => value !== undefined && value !== '')
  )
  if (Object.keys(payload).length === 0) throw new Error('四个结算字段全为空，无需加密。')

  const envelope = encryptAndCheck(payload, passphrase)
  if (!dealId) {
    throw new Error('为避免密文进入终端日志，加密必须指定 --deal=<合作编码> 或 --batch=<明文中转文件>。')
  }
  const rel = await writeSettlement(dealId, envelope)
  console.log(`已用站长口令写入 ${rel}。`)
}

main().catch((error) => {
  console.error(error.message || error)
  process.exitCode = 1
})
