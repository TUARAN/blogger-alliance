import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyBatchPrice,
  applyTierPrices,
  buildBrandHistory,
  buildNegotiationOptions,
  cents,
  compareRounds,
  computeMetrics,
  createEmptyQuote,
  duplicateQuote,
  formatYuan,
  getBloggerHistory,
  parseFollowers,
  recordRound,
  rowFromBlogger,
  statusText,
  suggestPrices,
  summarize
} from '../src/utils/quotes.js'
import {
  buildInternalQuotePayload,
  buildLedgerDraft,
  buildPublicQuotePayload,
  buildQuoteDocumentHtml,
  buildQuoteExcelHtml,
  buildWechatMessage
} from '../src/utils/quoteExports.js'
import {
  addRecipientsToQuoteEnvelope,
  decryptSettlementWithDevice,
  parseSettlementEnvelope,
  sealQuotePayload
} from '../src/utils/settlementCrypto.js'

function sampleRows() {
  return [
    { key: 'a', name: '甲', price: '100', cost: '40', listType: 'primary' },
    { key: 'b', name: '乙', price: '50', cost: '30', listType: 'primary' }
  ]
}

function sampleDraft() {
  const draft = createEmptyQuote()
  draft.brand = '测试品牌'
  draft.product = '测试产品'
  draft.deliveryRequirements = '每人一篇原创图文'
  draft.targetProfitRate = 50
  draft.minProfitRate = 30
  draft.rows = sampleRows()
  return draft
}

test('金额解析、逐人汇总、利润底线与成本缺失', () => {
  assert.equal(cents('100'), 10000)
  assert.equal(formatYuan(10000), '100')
  assert.equal(parseFollowers('12.5K+'), 12500)
  for (const value of ['', '-1', '1.001', 'NaN']) assert.throws(() => cents(value))

  const metrics = summarize(sampleRows(), { targetProfitRate: 50, minProfitRate: 30 })
  assert.equal(metrics.total, 15000)
  assert.equal(metrics.average, 7500)
  assert.equal(metrics.cost, 7000)
  assert.equal(metrics.grossProfit, 8000)
  assert.equal(metrics.marginRate, 53.33)
  assert.equal(metrics.minAcceptableTotal, 10000)
  assert.equal(metrics.remainingRoom, 5000)
  assert.equal(metrics.belowTarget, false)
  assert.equal(metrics.belowFloor, false)

  const withBackup = [...sampleRows(), { key: 'c', name: '丙', price: '999', cost: '1', listType: 'backup' }]
  assert.equal(summarize(withBackup).total, 15000)

  const missing = summarize([{ name: '甲', price: '100', cost: '' }])
  assert.equal(missing.cost, null)
  assert.equal(missing.costKnown, false)
  assert.equal(missing.costMissingCount, 1)
  assert.equal(missing.grossProfit, null)
  assert.equal(missing.marginRate, null)
  assert.equal(missing.minAcceptableTotal, null)

  assert.throws(() => summarize([...sampleRows(), { name: ' 甲', price: '1', cost: '1' }]), /不能重复/)
  assert.throws(() => summarize([{ name: '甲', price: '0', cost: '0' }]), /大于零/)
  assert.throws(() => summarize([]), /请添加博主/)

  const withOffer = computeMetrics({
    rows: sampleRows(),
    brandOfferTotal: '120',
    targetProfitRate: 50,
    minProfitRate: 30
  })
  assert.equal(withOffer.brandOfferTotal, 12000)
  assert.equal(withOffer.offerProfit, 5000)
  assert.equal(withOffer.offerMarginRate, 41.67)
  assert.equal(withOffer.offerRemainingRoom, 2000)
  assert.equal(withOffer.offerBelowFloor, false)
  assert.equal(withOffer.offerBelowTarget, true)
})

test('阶梯报价建议尊重目标总价/均价与锁定价格，批量与梯队设置可回退', () => {
  const rows = [
    { key: 'a', name: '甲', followers: '25K+', platforms: ['掘金', 'CSDN', '公众号'], influenceLevel: 4, difficultyLevel: 3, price: '200', cost: '', priceLocked: true },
    { key: 'b', name: '乙', followers: '12K+', platforms: ['掘金', 'CSDN'], influenceLevel: 3, difficultyLevel: 3, price: '', cost: '' },
    { key: 'c', name: '丙', followers: '6K+', platforms: ['公众号'], influenceLevel: 3, difficultyLevel: 4, price: '', cost: '' },
    { key: 'd', name: '丁', followers: '2K+', platforms: ['掘金', '知乎'], influenceLevel: 2, difficultyLevel: 2, price: '', cost: '' }
  ]
  const result = suggestPrices(rows, { targetAverage: '150' })
  assert.equal(result.targetTotalCents, 60000)
  assert.equal(result.achievedTotalCents, 60000)
  assert.equal(result.rows[0].price, '200')
  for (const row of result.rows.slice(1)) assert.ok(cents(row.price) > 0)
  assert.equal(result.rows.reduce((sum, row) => sum + cents(row.price), 0), 60000)
  assert.equal(result.explanations.length, 4)
  assert.ok(result.explanations.every((item) => item.reason))
  assert.throws(() => suggestPrices(rows, {}), /目标总价或目标均价/)

  const totalResult = suggestPrices(rows, { targetTotal: '500', roundToCents: 100 })
  assert.equal(totalResult.achievedTotalCents, 50000)
  assert.equal(totalResult.rows[0].price, '200')

  const batch = applyBatchPrice(rows, '120', { keys: ['b'] })
  assert.equal(batch[0].price, '200')
  assert.equal(batch[1].price, '120')
  assert.equal(batch[2].price, '')
  assert.equal(rows[1].price, '')

  const tiered = applyTierPrices(
    [
      { key: 'a', name: '甲', tier: 'A', price: '100', priceLocked: true, listType: 'primary' },
      { key: 'b', name: '乙', tier: 'A', price: '', listType: 'primary' },
      { key: 'c', name: '丙', tier: 'B', price: '', listType: 'primary' }
    ],
    { A: '300', B: '250' }
  )
  assert.equal(tiered[0].price, '100')
  assert.equal(tiered[1].price, '300')
  assert.equal(tiered[2].price, '250')

  const fromBlogger = rowFromBlogger({
    id: 1,
    name: '测试博主',
    followers: '8K+',
    introduction: '简介',
    socialAccounts: [{ platform: '微信公众号：测试' }, { platform: '掘金' }],
    expandedContent: { specialties: ['前端'], achievements: ['优秀作者'] }
  })
  assert.equal(fromBlogger.primaryPlatform, '微信公众号')
  assert.equal(fromBlogger.followersK, 8)
  assert.equal(fromBlogger.tier, 'C')
  assert.deepEqual(fromBlogger.specialties, ['前端'])
})

test('多轮议价保留独立快照、状态流转、成交锁定与任意两轮对比', () => {
  const draft = sampleDraft()
  assert.throws(() => recordRound(null, draft, 'counter_offer', { brandOfferTotal: '120' }), /首次报价/)

  const first = recordRound(null, draft, 'initial_quote', { note: '首次', now: '2026-01-01T00:00:00Z' })
  assert.equal(first.status, 'quoted')
  assert.equal(first.rounds.length, 1)
  assert.equal(first.rounds[0].metrics.total, 15000)
  assert.equal(first.rounds[0].note, '首次')

  draft.brandOffer = '120'
  const counter = recordRound(first, draft, 'counter_offer', { note: '还价', now: '2026-01-02T00:00:00Z' })
  assert.equal(counter.status, 'negotiating')
  assert.equal(counter.rounds[1].brandOfferTotal, 12000)
  assert.equal(counter.rounds[1].metrics.offerProfit, 5000)

  draft.rows = [draft.rows[0]]
  const adjusted = recordRound(counter, draft, 'adjust_headcount', { note: '减员', now: '2026-01-03T00:00:00Z' })
  const diff = compareRounds(counter.rounds[1], adjusted.rounds[2])
  assert.equal(diff.totalDelta, -5000)
  assert.equal(diff.concession, 5000)
  assert.equal(diff.concessionRate, 33.33)
  assert.equal(diff.profitDelta, -2000)
  assert.equal(diff.countDelta, -1)
  assert.deepEqual(diff.removed.map((row) => row.name), ['乙'])

  draft.dealTotal = '95'
  const won = recordRound(adjusted, draft, 'confirm_deal', { note: '成交', now: '2026-01-04T00:00:00Z' })
  assert.equal(won.status, 'won')
  assert.equal(won.rounds[3].dealTotal, 9500)
  assert.equal(won.rounds[3].final.total, 9500)
  assert.equal(won.rounds[3].final.grossProfit, 5500)
  assert.equal(won.rounds[3].final.marginRate, 57.89)
  assert.throws(() => recordRound(won, draft, 'revise_quote'), /已成交/)
  assert.throws(() => recordRound(first, draft, 'confirm_deal', { dealTotal: '' }), /最终成交总额/)

  const paused = recordRound(first, draft, 'pause', { now: '2026-01-05T00:00:00Z' })
  assert.equal(paused.paused, true)
  assert.match(statusText(paused), /暂缓/)
  const cancelled = recordRound(first, draft, 'cancel', { now: '2026-01-06T00:00:00Z' })
  assert.equal(cancelled.status, 'cancelled')
  const expired = recordRound(first, draft, 'expire', { now: '2026-01-07T00:00:00Z' })
  assert.equal(expired.status, 'expired')
})

test('压价调整方案只读生成，不自动修改正式报价', () => {
  const rows = [
    { key: 'a', name: '甲', price: '100', cost: '40', listType: 'primary', platforms: ['掘金'] },
    { key: 'b', name: '乙', price: '80', cost: '30', listType: 'primary', platforms: ['掘金'] },
    { key: 'c', name: '丙', price: '60', cost: '20', listType: 'primary', platforms: ['掘金'] }
  ]
  const before = JSON.stringify(rows)
  const result = buildNegotiationOptions({
    rows,
    targetOfferCents: 20000,
    targetProfitRate: 50,
    minProfitRate: 40,
    deliveryRequirements: '原创图文',
    candidates: [{ name: '新博主', followers: '2K+', platforms: ['掘金'], tier: 'D', price: '50', cost: '20' }]
  })
  assert.equal(JSON.stringify(rows), before)
  assert.equal(result.options.length, 5)
  assert.deepEqual(result.options.map((item) => item.kind), [
    'reduce_prices', 'reduce_headcount', 'swap_bloggers', 'reduce_delivery', 'package_discount'
  ])
  for (const option of result.options) {
    assert.ok(option.rows)
    assert.ok(option.metrics)
  }
  assert.equal(result.options[0].metrics.total, 20000)
  assert.equal(result.options[1].metrics.count, 2)
  assert.ok(result.options[2].rows.some((row) => row.name === '新博主'))
  assert.equal(result.options[3].metrics.total, 20000)
  assert.match(result.options[3].deliverySuggestion, /缩减/)
  assert.equal(result.options[4].metrics.total, 20000)

  const strict = buildNegotiationOptions({
    rows,
    targetOfferCents: 10000,
    targetProfitRate: 80,
    minProfitRate: 80
  })
  assert.ok(strict.options.some((option) => option.warnings.some((warning) => warning.includes('最低可接受成交价'))))
})

test('品牌历史、博主历史、复制新一期与报价文案隔离内部字段', () => {
  const draft = sampleDraft()
  draft.rows = [
    {
      key: 'a', name: '甲', price: '100', cost: '37.77', listType: 'primary',
      followers: '10K+', primaryPlatform: '掘金', specialties: ['前端'],
      advantages: ['优势A'], recommendation: '推荐甲', suggestedDirection: '方向甲'
    },
    {
      key: 'b', name: '保密备选', price: '50', cost: '20', listType: 'backup',
      followers: '5K+', primaryPlatform: 'CSDN', specialties: ['后端'],
      advantages: ['优势B'], recommendation: '推荐乙', suggestedDirection: '方向乙'
    }
  ]
  draft.internalNotes = 'SECRET_INTERNAL_NOTE'
  const quoted = recordRound(draft, draft, 'initial_quote', { note: '内部备注', now: '2026-01-01T00:00:00Z' })
  quoted.brand = 'TestBrand'
  quoted.rows = draft.rows
  quoted.status = 'won'
  quoted.rounds[0].dealTotal = 9000
  quoted.rounds[0].final = { total: 9000, grossProfit: 4000, marginRate: 44.44 }
  quoted.linkedDealId = 'test-brand-1'
  quoted._revision = 3
  quoted._cipher = 'cipher'

  const publicPayload = buildPublicQuotePayload(quoted)
  const publicJson = JSON.stringify(publicPayload)
  assert.equal(publicPayload.rows.length, 1)
  assert.ok(!publicJson.includes('37.77'))
  assert.ok(!publicJson.includes('保密备选'))
  assert.ok(!publicJson.includes('SECRET_INTERNAL_NOTE'))
  assert.equal(publicPayload.summary.totalCents, 10000)

  const internalPayload = buildInternalQuotePayload(quoted)
  assert.ok(JSON.stringify(internalPayload).includes('37.77'))
  assert.ok(JSON.stringify(internalPayload).includes('SECRET_INTERNAL_NOTE'))
  assert.ok(JSON.stringify(internalPayload).includes('保密备选'))
  assert.equal(internalPayload.negotiationHistory.length, 1)

  const brandHtml = buildQuoteDocumentHtml(quoted, 'brand')
  assert.ok(!brandHtml.includes('37.77'))
  assert.ok(!brandHtml.includes('SECRET_INTERNAL_NOTE'))
  assert.ok(!brandHtml.includes('保密备选'))
  assert.ok(!brandHtml.includes('采购成本'))
  const internalHtml = buildQuoteDocumentHtml(quoted, 'internal')
  assert.ok(internalHtml.includes('37.77'))
  assert.ok(internalHtml.includes('SECRET_INTERNAL_NOTE'))
  assert.ok(internalHtml.includes('采购成本'))

  const withBlankBackup = {
    ...quoted,
    rows: [...quoted.rows, { name: '空白备选', listType: 'backup', price: '', cost: '', followers: '1K+' }]
  }
  assert.ok(buildQuoteDocumentHtml(withBlankBackup, 'internal').includes('空白备选'))
  assert.ok(buildQuoteExcelHtml(withBlankBackup, 'internal').includes('空白备选'))

  const brandExcel = buildQuoteExcelHtml(quoted, 'brand')
  assert.ok(!brandExcel.includes('37.77'))
  assert.ok(!brandExcel.includes('保密备选'))
  const internalExcel = buildQuoteExcelHtml(quoted, 'internal')
  assert.ok(internalExcel.includes('37.77'))
  assert.ok(internalExcel.includes('保密备选'))

  const wechat = buildWechatMessage(quoted)
  assert.ok(wechat.includes('甲'))
  assert.ok(!wechat.includes('37.77'))
  assert.ok(!wechat.includes('保密备选'))
  assert.ok(!wechat.includes('SECRET_INTERNAL_NOTE'))

  const ledger = buildLedgerDraft(quoted)
  assert.equal(ledger.settlement, null)
  assert.ok(!JSON.stringify(ledger).includes('37.77'))
  assert.ok(!('price' in ledger) && !('cost' in ledger))

  const xss = buildQuoteDocumentHtml({
    ...quoted,
    rows: [{ ...draft.rows[0], recommendation: '<img src=x onerror=1>' }]
  }, 'brand')
  assert.ok(!xss.includes('<img src=x'))
  assert.ok(xss.includes('&lt;img'))

  const deals = [
    { id: 'test-brand-1', brand: 'Test Brand', service: 'CPC', progress: '已完成', remark: '', updatedAt: '2026.1.1' }
  ]
  const reports = [
    { id: 'r1', cooperationId: 'test-brand-1', author: '甲、丙', stats: { reads: 1000 }, authorSections: [] }
  ]
  const history = buildBrandHistory({ brand: 'testbrand', quotes: [quoted], deals, reports })
  assert.equal(history.quotes.length, 1)
  assert.equal(history.deals.length, 1)
  assert.equal(history.reports.length, 1)
  assert.deepEqual(new Set(history.previousBloggers), new Set(['甲', '丙']))
  assert.equal(history.summary.totalReads, 1000)
  assert.equal(history.quotes[0].concession, 1000)
  assert.equal(history.quotes[0].averagePrice, 10000)

  const bloggerHistory = getBloggerHistory('甲', { quotes: [quoted], reports })
  assert.equal(bloggerHistory.cooperationCount, 1)
  assert.equal(bloggerHistory.totalReads, 1000)
  assert.equal(bloggerHistory.lastPrice, '100')

  const copy = duplicateQuote(quoted)
  assert.notEqual(copy.id, quoted.id)
  assert.equal(copy.status, 'draft')
  assert.equal(copy.rounds.length, 0)
  assert.equal(copy._revision, undefined)
  assert.equal(copy._cipher, undefined)
  assert.equal(copy.rows[0].name, '甲')
  assert.notEqual(copy.rows[0].key, quoted.rows[0].key)
})

test('设备多收件人加密往返、未授权拒绝、篡改拒绝与新设备追加授权', async () => {
  async function makeDevice(kid) {
    const pair = await crypto.subtle.generateKey(
      { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      false,
      ['encrypt', 'decrypt']
    )
    return {
      kid,
      userId: `user-${kid}`,
      label: `设备 ${kid}`,
      publicKeyJwk: await crypto.subtle.exportKey('jwk', pair.publicKey),
      privateKey: pair.privateKey
    }
  }
  const device1 = await makeDevice('device-1')
  const device2 = await makeDevice('device-2')
  const device3 = await makeDevice('device-3')
  const payload = {
    brand: 'SecretBrand',
    internalNotes: 'SECRET_QUOTE_NOTE',
    rows: [{ name: '甲', price: '100', cost: '37.77' }],
    rounds: []
  }
  const sealed = await sealQuotePayload(payload, [device1, device2])
  assert.equal(typeof sealed, 'string')
  assert.ok(!sealed.includes('SecretBrand'))
  assert.ok(!sealed.includes('37.77'))
  assert.ok(!sealed.includes('SECRET_QUOTE_NOTE'))
  assert.equal(parseSettlementEnvelope(sealed).recipients.length, 2)

  assert.deepEqual(await decryptSettlementWithDevice(sealed, device1), payload)
  assert.deepEqual(await decryptSettlementWithDevice(sealed, device2), payload)
  await assert.rejects(decryptSettlementWithDevice(sealed, device3), /SETTLEMENT_DEVICE_NOT_AUTHORIZED/)
  await assert.rejects(decryptSettlementWithDevice({ ...JSON.parse(sealed), tag: 'AAAA' }, device1))

  const shared = await addRecipientsToQuoteEnvelope(sealed, device1, [device1, device2, device3])
  assert.equal(parseSettlementEnvelope(shared).recipients.length, 3)
  assert.deepEqual(await decryptSettlementWithDevice(shared, device3), payload)
  const sameAgain = await addRecipientsToQuoteEnvelope(shared, device1, [device1, device2, device3])
  assert.equal(sameAgain, shared)
})
