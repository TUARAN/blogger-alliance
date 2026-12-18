import process from 'node:process'
import { loadAndValidateDeals } from './lib/ledgerDeals.mjs'
import { loadAndValidateOpsSummaries } from './lib/ledgerOpsSummaries.mjs'
import { loadAndValidateReports } from './lib/ledgerReports.mjs'
import { loadAndValidateAnnualReports } from './lib/ledgerAnnualReports.mjs'
import {
  isDeviceEnvelope,
  isLegacyEnvelope,
  isPassphraseEnvelope
} from './lib/settlementEnvelope.mjs'

/**
 * 校验 data/ledger 下的合作台账、推广报告、年度总览与运营支撑总结。
 * 本地与 CI 都用它做提交前门禁。有 error 时退出码非 0（阻断 CI）；warning 不阻断。
 *
 * 用法：npm run ledger:validate
 */

async function main() {
  const { files, records, errors: dealErrors, warnings: dealWarnings } = await loadAndValidateDeals()
  const {
    files: summaryFiles,
    records: summaryRecords,
    errors: summaryErrors
  } = await loadAndValidateOpsSummaries()
  const dealIds = new Set(records.map((record) => record.id))
  const {
    files: reportFiles,
    errors: reportErrors,
    warnings: reportWarnings
  } = await loadAndValidateReports({ dealIds })
  const {
    files: annualFiles,
    errors: annualErrors,
    warnings: annualWarnings
  } = await loadAndValidateAnnualReports()
  const errors = [...dealErrors, ...summaryErrors, ...reportErrors, ...annualErrors]
  const warnings = [...dealWarnings, ...reportWarnings, ...annualWarnings]

  if (files.length === 0) {
    console.error('data/ledger/deals/ 下没有任何合作文件。')
    process.exitCode = 1
    return
  }

  for (const warning of warnings) {
    console.warn(`⚠ ${warning}`)
  }

  if (errors.length > 0) {
    for (const error of errors) {
      console.error(`✗ ${error}`)
    }
    console.error(`\n校验未通过：${errors.length} 个错误，${records.length}/${files.length} 个文件已解析。`)
    process.exitCode = 1
    return
  }

  const encrypted = records.filter((r) => r.settlement != null).length
  const legacy = records.filter((r) => isLegacyEnvelope(r.settlement)).length
  const device = records.filter((r) => isDeviceEnvelope(r.settlement)).length
  const passphrase = records.filter((r) => isPassphraseEnvelope(r.settlement)).length
  const encryptedSummaries = summaryRecords.filter((r) => r.settlement != null).length
  const legacySummaries = summaryRecords.filter((r) => isLegacyEnvelope(r.settlement)).length
  const deviceSummaries = summaryRecords.filter((r) => isDeviceEnvelope(r.settlement)).length
  const passphraseSummaries = summaryRecords.filter((r) => isPassphraseEnvelope(r.settlement)).length
  if (device + deviceSummaries > 0) {
    console.warn(`⚠ ${device + deviceSummaries} 条结算仍是旧 v2 设备密文，需从原始资料用站长口令重新加密。`)
  }
  console.log(`✓ 校验通过：${records.length} 条合作，${encrypted} 条含加密结算（v1=${legacy}, v2=${device}, v3=${passphrase}）；${reportFiles.length} 份推广报告；${annualFiles.length} 份年度总览；${summaryFiles.length} 份运营支撑总结，${encryptedSummaries} 份含密文（v1=${legacySummaries}, v2=${deviceSummaries}, v3=${passphraseSummaries}）；${warnings.length} 个字段告警。`)
}

main().catch((error) => {
  console.error(error.message || error)
  process.exitCode = 1
})
