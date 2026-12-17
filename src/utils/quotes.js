export const QUOTE_STATUS = {
  draft: '草稿',
  quoted: '已报价',
  negotiating: '议价中',
  won: '已成交',
  cancelled: '已取消',
  expired: '已过期'
}

export const ROUND_ACTIONS = [
  { id: 'initial_quote', label: '联盟首次报价', status: 'quoted' },
  { id: 'counter_offer', label: '品牌还价', status: 'negotiating' },
  { id: 'revise_quote', label: '联盟再次报价', status: 'negotiating' },
  { id: 'adjust_headcount', label: '调整合作人数', status: 'negotiating' },
  { id: 'swap_blogger', label: '更换合作博主', status: 'negotiating' },
  { id: 'adjust_delivery', label: '调整交付内容', status: 'negotiating' },
  { id: 'pause', label: '暂缓合作', status: null, paused: true },
  { id: 'confirm_deal', label: '最终确认成交', status: 'won' },
  { id: 'cancel', label: '合作取消', status: 'cancelled' },
  { id: 'expire', label: '标记已过期', status: 'expired' }
]

export const PRICING_CONFIG = {
  tiers: [
    { id: 'A', label: '头部', minFollowersK: 20, multiplier: 1.35 },
    { id: 'B', label: '中腰部', minFollowersK: 10, multiplier: 1.15 },
    { id: 'C', label: '成长型', minFollowersK: 5, multiplier: 1 },
    { id: 'D', label: '基础铺量', minFollowersK: 0, multiplier: 0.85 }
  ],
  platformBonusPerExtra: 0.03,
  maxPlatformBonus: 0.12,
  influenceStep: 0.08,
  difficultyStep: 0.05,
  historicalReadsCap: 0.15,
  historicalPriceCap: 0.2,
  roundToCents: 5000
}

export function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function deepClone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
}

function optionalNumber(value) {
  if (value === '' || value == null) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

export function cents(value) {
  const text = String(value ?? '').trim()
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(text)) throw Error('金额请填写非负数字，最多两位小数。')
  return Math.round(Number(text) * 100)
}

function safeCents(value) {
  try {
    return value == null || String(value).trim() === '' ? null : cents(value)
  } catch {
    return null
  }
}

export function formatYuan(amountCents) {
  const value = Number(amountCents) / 100
  if (!Number.isFinite(value)) return ''
  return Number.isInteger(value) ? String(value) : String(round2(value))
}

export function money(amount) {
  if (amount == null || !Number.isFinite(Number(amount))) return '—'
  return (Number(amount) / 100).toLocaleString('zh-CN', { style: 'currency', currency: 'CNY' })
}

export function formatPercent(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—'
  return `${round2(value)}%`
}

export function parseFollowers(value) {
  const text = String(value ?? '').replace(/,/g, '').trim()
  const match = text.match(/([\d.]+)\s*([kKwW万]?)/)
  if (!match) return 0
  let number = Number(match[1])
  if (!Number.isFinite(number)) return 0
  const unit = match[2].toLowerCase()
  if (unit === 'k') number *= 1000
  else if (unit === 'w' || unit === '万') number *= 10000
  return Math.round(number)
}

export function tierForFollowers(followersK, config = PRICING_CONFIG) {
  const value = Number(followersK) || 0
  return config.tiers.find((tier) => value >= tier.minFollowersK) || config.tiers[config.tiers.length - 1]
}

export function platformName(raw) {
  return String(raw || '').split(/[：:]/)[0].trim()
}

export function rowFromBlogger(blogger, options = {}) {
  const accounts = Array.isArray(blogger?.socialAccounts) ? blogger.socialAccounts : []
  const platforms = [...new Set(accounts.map((account) => platformName(account.platform)).filter(Boolean))]
  const specialties = Array.isArray(blogger?.expandedContent?.specialties)
    ? [...blogger.expandedContent.specialties]
    : []
  const advantages = Array.isArray(blogger?.expandedContent?.achievements)
    ? [...blogger.expandedContent.achievements]
    : []
  const followersK = round2(parseFollowers(blogger?.followers) / 1000)
  const tier = tierForFollowers(followersK)
  return {
    key: newId(),
    bloggerId: blogger?.id ?? null,
    name: String(options.name || blogger?.name || '').trim(),
    avatar: blogger?.avatar || '',
    introduction: blogger?.introduction || '',
    followers: blogger?.followers || '',
    followersK,
    platforms,
    primaryPlatform: options.primaryPlatform || platforms[0] || '',
    specialties,
    advantages,
    recommendation: options.recommendation || '',
    suggestedDirection: options.suggestedDirection || specialties.slice(0, 3).join('、'),
    listType: options.listType || 'primary',
    tier: tier.id,
    price: options.price || '',
    cost: options.cost || '',
    priceLocked: Boolean(options.priceLocked),
    influenceLevel: optionalNumber(options.influenceLevel) ?? 3,
    difficultyLevel: optionalNumber(options.difficultyLevel) ?? 3,
    historicalReads: optionalNumber(options.historicalReads),
    historicalPrice: options.historicalPrice || '',
    previouslyCooperated: Boolean(options.previouslyCooperated)
  }
}

export function createEmptyQuote() {
  const now = new Date().toISOString()
  return {
    id: newId(),
    schemaVersion: 2,
    brand: '',
    product: '',
    batch: '',
    requirements: '',
    budgetMin: '',
    budgetMax: '',
    expectedCount: '',
    platforms: [],
    contentFormats: [],
    deliveryRequirements: '每位博主在指定主平台发布一篇原创图文，其他平台同步以双方确认为准。',
    targetAverage: '',
    targetProfitRate: 30,
    minProfitRate: 15,
    minAcceptableTotal: '',
    publishDate: '',
    validUntil: '',
    brandOffer: '',
    dealTotal: '',
    status: 'draft',
    paused: false,
    internalNotes: '',
    linkedDealId: '',
    createdAt: now,
    updatedAt: now,
    rows: [],
    rounds: []
  }
}

function validateNames(rows) {
  const names = new Set()
  for (const row of rows) {
    const name = String(row?.name || '').trim().toLowerCase()
    if (!name) throw Error('请填写博主昵称。')
    if (names.has(name)) throw Error('博主昵称不能重复。')
    names.add(name)
  }
}

export function summarize(rows, options = {}) {
  if (!Array.isArray(rows) || rows.length === 0) throw Error('请添加博主。')
  validateNames(rows)
  const included = rows.filter((row) => (row.listType || 'primary') !== 'backup')
  if (included.length === 0) throw Error('请至少添加一位正式名单博主。')

  let total = 0
  let cost = 0
  let costMissingCount = 0
  for (const row of included) {
    let price
    try {
      price = cents(row.price)
    } catch {
      throw Error(`${String(row.name || '').trim() || '博主'} 的报价无效：请填写非负数字，最多两位小数。`)
    }
    if (!price) throw Error('博主报价须大于零。')
    total += price

    if (row.cost == null || String(row.cost).trim() === '') {
      costMissingCount += 1
      continue
    }
    let amount
    try {
      amount = cents(row.cost)
    } catch {
      throw Error(`${String(row.name || '').trim() || '博主'} 的采购成本无效：请填写非负数字，最多两位小数。`)
    }
    if (costMissingCount === 0) cost += amount
  }

  const costKnown = costMissingCount === 0
  const effectiveCost = costKnown ? cost : null
  const average = Math.round(total / included.length)
  const grossProfit = costKnown ? total - cost : null
  const marginRate = costKnown && total > 0 ? round2(grossProfit / total * 100) : null
  const targetProfitRate = optionalNumber(options.targetProfitRate)
  const minProfitRate = optionalNumber(options.minProfitRate)

  let minAcceptableTotal = null
  if (options.minAcceptableOverrideCents != null && Number.isFinite(Number(options.minAcceptableOverrideCents))) {
    minAcceptableTotal = Math.max(0, Math.round(Number(options.minAcceptableOverrideCents)))
  } else if (costKnown && minProfitRate != null) {
    if (minProfitRate >= 100) throw Error('最低利润率须小于 100%。')
    minAcceptableTotal = Math.ceil(cost / (1 - minProfitRate / 100))
  }

  return {
    count: included.length,
    total,
    average,
    cost: effectiveCost,
    costKnown,
    costMissingCount,
    grossProfit,
    marginRate,
    targetProfitRate,
    minProfitRate,
    minAcceptableTotal,
    remainingRoom: minAcceptableTotal != null ? total - minAcceptableTotal : null,
    belowTarget: targetProfitRate != null && marginRate != null && marginRate + 1e-9 < targetProfitRate,
    belowFloor: minAcceptableTotal != null && total < minAcceptableTotal
  }
}

export function computeMetrics(options = {}) {
  const summary = summarize(options.rows || [], options)
  const offerRaw = options.brandOfferTotal
  let brandOfferTotal = null
  if (offerRaw != null && String(offerRaw).trim() !== '') {
    const offer = typeof offerRaw === 'number' ? Math.round(offerRaw) : cents(offerRaw)
    if (offer > 0) brandOfferTotal = offer
  }
  const offerProfit = brandOfferTotal != null && summary.costKnown
    ? brandOfferTotal - summary.cost
    : null
  const offerMarginRate = offerProfit != null && brandOfferTotal > 0
    ? round2(offerProfit / brandOfferTotal * 100)
    : null
  const offerRemainingRoom = brandOfferTotal != null && summary.minAcceptableTotal != null
    ? brandOfferTotal - summary.minAcceptableTotal
    : null

  return {
    ...summary,
    brandOfferTotal,
    offerProfit,
    offerMarginRate,
    offerRemainingRoom,
    offerBelowFloor: brandOfferTotal != null
      && summary.minAcceptableTotal != null
      && brandOfferTotal < summary.minAcceptableTotal,
    offerBelowTarget: offerMarginRate != null
      && summary.targetProfitRate != null
      && offerMarginRate + 1e-9 < summary.targetProfitRate
  }
}

export function safeMetrics(options = {}) {
  try {
    return { ok: true, ...computeMetrics(options) }
  } catch (error) {
    return { ok: false, error: error.message || '报价数据无效。' }
  }
}

export function effectiveStatus(record, now = new Date()) {
  const status = record?.status || 'draft'
  if (!['draft', 'quoted', 'negotiating'].includes(status)) return status
  const match = String(record?.validUntil || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return status
  const end = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 59, 999)
  if (!Number.isFinite(end.getTime())) return status
  return end.getTime() < now.getTime() ? 'expired' : status
}

export function statusText(record) {
  const status = effectiveStatus(record)
  if (record?.paused && ['draft', 'quoted', 'negotiating'].includes(status)) {
    return `${QUOTE_STATUS[status] || status} · 暂缓`
  }
  return QUOTE_STATUS[status] || status || '草稿'
}

const EDITABLE_FIELDS = [
  'brand', 'product', 'batch', 'requirements', 'budgetMin', 'budgetMax', 'expectedCount',
  'platforms', 'contentFormats', 'deliveryRequirements', 'targetAverage', 'targetProfitRate',
  'minProfitRate', 'minAcceptableTotal', 'publishDate', 'validUntil', 'brandOffer', 'dealTotal',
  'internalNotes', 'linkedDealId', 'rows'
]

function normalizeEditable(next) {
  next.brand = String(next.brand || '').trim()
  next.product = String(next.product || '').trim()
  next.batch = String(next.batch || '').trim()
  next.requirements = String(next.requirements || '').trim()
  next.deliveryRequirements = String(next.deliveryRequirements || '').trim()
  next.platforms = Array.isArray(next.platforms) ? next.platforms.map((item) => String(item).trim()).filter(Boolean) : []
  next.contentFormats = Array.isArray(next.contentFormats) ? next.contentFormats.map((item) => String(item).trim()).filter(Boolean) : []
  next.rows = Array.isArray(next.rows) ? next.rows.map((row) => ({ ...row })) : []
  return next
}

export function saveDraft(record, draft) {
  const base = record || createEmptyQuote()
  if (base.status === 'won' || base.status === 'cancelled') {
    throw Error('已成交或已取消的报价不可修改，请复制方案新建一期。')
  }
  const now = new Date().toISOString()
  const next = deepClone(base)
  for (const field of EDITABLE_FIELDS) {
    if (draft && Object.prototype.hasOwnProperty.call(draft, field)) next[field] = deepClone(draft[field])
  }
  normalizeEditable(next)
  next.id = base.id || newId()
  next.createdAt = base.createdAt || now
  next.updatedAt = now
  next.rounds = deepClone(base.rounds || [])
  next.status = base.status === 'expired' ? 'draft' : (base.status || 'draft')
  next.paused = base.paused || false
  return next
}

export function roundActionDefinition(actionId) {
  const definition = ROUND_ACTIONS.find((item) => item.id === actionId)
  if (!definition) throw Error('未知的议价动作。')
  return definition
}

function actionNeedsPreviousRound(actionId) {
  return ['counter_offer', 'revise_quote', 'adjust_headcount', 'swap_blogger', 'adjust_delivery', 'confirm_deal', 'cancel'].includes(actionId)
}

function latestBrandOffer(rounds) {
  for (let index = rounds.length - 1; index >= 0; index -= 1) {
    if (rounds[index]?.brandOfferTotal) return rounds[index].brandOfferTotal
  }
  return null
}

export function recordRound(record, draft, actionId, options = {}) {
  const definition = roundActionDefinition(actionId)
  if (record && ['won', 'cancelled'].includes(record.status)) {
    throw Error('已成交或已取消的报价不可继续议价，请复制方案新建一期。')
  }
  if (actionId === 'expire') {
    const next = saveDraft(record, draft)
    next.status = 'expired'
    next.updatedAt = new Date(options.now || Date.now()).toISOString()
    return next
  }
  if (!String(draft?.brand || '').trim()) throw Error('请填写品牌名称。')

  const base = record || createEmptyQuote()
  const previousRounds = base.rounds || []
  if (actionNeedsPreviousRound(actionId) && previousRounds.length === 0) {
    throw Error('请先记录联盟首次报价，再进行议价或成交。')
  }

  const offerInput = options.brandOfferTotal ?? draft.brandOffer
  const dealInput = options.dealTotal ?? draft.dealTotal
  const offerCents = safeCents(offerInput)
  const dealCents = safeCents(dealInput)

  if (actionId === 'counter_offer' && !offerCents) throw Error('请填写品牌还价总额。')
  if (actionId === 'confirm_deal' && !dealCents) throw Error('请填写最终成交总额。')

  const metrics = computeMetrics({
    rows: draft.rows,
    brandOfferTotal: offerCents ?? latestBrandOffer(previousRounds),
    targetProfitRate: draft.targetProfitRate,
    minProfitRate: draft.minProfitRate,
    minAcceptableOverrideCents: draft.minAcceptableTotal === '' || draft.minAcceptableTotal == null
      ? null
      : safeCents(draft.minAcceptableTotal)
  })
  if (metrics.costMissingCount > 0 && actionId === 'confirm_deal') {
    throw Error('确认成交前请补齐所有正式名单博主的采购成本。')
  }

  const now = new Date(options.now || Date.now())
  const nowIso = now.toISOString()
  const nextStatus = definition.status || base.status || 'draft'
  const paused = actionId === 'pause'

  const snapshot = {
    id: newId(),
    at: nowIso,
    actionId,
    action: definition.label,
    status: nextStatus,
    paused,
    rows: deepClone(draft.rows || []),
    platforms: deepClone(draft.platforms || []),
    contentFormats: deepClone(draft.contentFormats || []),
    deliveryRequirements: String(draft.deliveryRequirements || '').trim(),
    requirements: String(draft.requirements || '').trim(),
    expectedCount: draft.expectedCount ?? '',
    note: String(options.note || '').trim(),
    brandOfferTotal: offerCents ?? latestBrandOffer(previousRounds),
    dealTotal: actionId === 'confirm_deal' ? dealCents : null,
    metrics
  }

  if (actionId === 'confirm_deal') {
    const finalProfit = metrics.costKnown ? dealCents - metrics.cost : null
    const finalMarginRate = finalProfit != null && dealCents > 0
      ? round2(finalProfit / dealCents * 100)
      : null
    snapshot.final = {
      total: dealCents,
      cost: metrics.cost,
      grossProfit: finalProfit,
      marginRate: finalMarginRate,
      belowFloor: metrics.minAcceptableTotal != null && dealCents < metrics.minAcceptableTotal,
      belowTarget: finalMarginRate != null
        && metrics.targetProfitRate != null
        && finalMarginRate + 1e-9 < metrics.targetProfitRate
    }
  }

  const next = saveDraft(base, draft)
  next.status = nextStatus
  next.paused = paused
  next.updatedAt = nowIso
  next.rounds = [...deepClone(previousRounds), snapshot]
  return next
}

export function duplicateQuote(record) {
  const now = new Date().toISOString()
  const next = deepClone(record || createEmptyQuote())
  delete next._revision
  delete next._updatedAt
  delete next._cipher
  next.id = newId()
  next.status = 'draft'
  next.paused = false
  next.createdAt = now
  next.updatedAt = now
  next.rounds = []
  next.brandOffer = ''
  next.dealTotal = ''
  next.linkedDealId = ''
  next.publishDate = ''
  next.validUntil = ''
  next.rows = (next.rows || []).map((row) => ({ ...row, key: newId() }))
  return next
}

export function compareRounds(fromRound, toRound) {
  if (!fromRound || !toRound) throw Error('请选择要对比的两轮方案。')
  const from = fromRound.metrics || {}
  const to = toRound.metrics || {}
  const totalDelta = (to.total ?? 0) - (from.total ?? 0)
  const concession = (from.total ?? 0) - (to.total ?? 0)
  const diffOrNull = (a, b) => (a == null || b == null ? null : b - a)

  const fromRows = new Map((fromRound.rows || []).map((row) => [String(row.name || '').trim().toLowerCase(), row]))
  const toRows = new Map((toRound.rows || []).map((row) => [String(row.name || '').trim().toLowerCase(), row]))
  const added = []
  const removed = []
  const changed = []
  for (const [key, row] of toRows) {
    if (!fromRows.has(key)) added.push({ ...row })
  }
  for (const [key, row] of fromRows) {
    if (!toRows.has(key)) removed.push({ ...row })
    else {
      const nextRow = toRows.get(key)
      const priceBefore = safeCents(row.price)
      const priceAfter = safeCents(nextRow.price)
      const costBefore = safeCents(row.cost)
      const costAfter = safeCents(nextRow.cost)
      const changes = []
      if (priceBefore !== priceAfter) changes.push('price')
      if (costBefore !== costAfter) changes.push('cost')
      if ((row.listType || 'primary') !== (nextRow.listType || 'primary')) changes.push('listType')
      if ((row.tier || '') !== (nextRow.tier || '')) changes.push('tier')
      if (changes.length) {
        changed.push({
          name: nextRow.name,
          changes,
          priceBefore,
          priceAfter,
          priceDelta: priceBefore != null && priceAfter != null ? priceAfter - priceBefore : null,
          costBefore,
          costAfter,
          costDelta: costBefore != null && costAfter != null ? costAfter - costBefore : null
        })
      }
    }
  }

  return {
    fromRound,
    toRound,
    totalDelta,
    totalChangeRate: from.total ? round2(totalDelta / from.total * 100) : null,
    concession,
    concessionRate: from.total ? round2(concession / from.total * 100) : null,
    averageDelta: diffOrNull(from.average, to.average),
    costDelta: diffOrNull(from.cost, to.cost),
    profitDelta: diffOrNull(from.grossProfit, to.grossProfit),
    marginDelta: diffOrNull(from.marginRate, to.marginRate),
    brandOfferDelta: diffOrNull(fromRound.brandOfferTotal, toRound.brandOfferTotal),
    dealDelta: diffOrNull(fromRound.dealTotal, toRound.dealTotal),
    countDelta: (to.count ?? 0) - (from.count ?? 0),
    expectedCountDelta: (Number(toRound.expectedCount) || 0) - (Number(fromRound.expectedCount) || 0),
    deliveryChanged: String(fromRound.deliveryRequirements || '') !== String(toRound.deliveryRequirements || '')
      || JSON.stringify(fromRound.platforms || []) !== JSON.stringify(toRound.platforms || [])
      || JSON.stringify(fromRound.contentFormats || []) !== JSON.stringify(toRound.contentFormats || []),
    added,
    removed,
    changed
  }
}

export function pricingWeight(row, options = {}) {
  const config = options.config || PRICING_CONFIG
  const followersK = optionalNumber(row.followersK) ?? round2(parseFollowers(row.followers) / 1000)
  const tier = tierForFollowers(followersK, config)
  const platformCount = Array.isArray(row.platforms) ? row.platforms.length : 0
  const platformBonus = Math.min(
    config.maxPlatformBonus,
    Math.max(0, platformCount - 1) * config.platformBonusPerExtra
  )
  const influenceBonus = (clamp(optionalNumber(row.influenceLevel) ?? 3, 1, 5) - 3) * config.influenceStep
  const difficultyBonus = (clamp(optionalNumber(row.difficultyLevel) ?? 3, 1, 5) - 3) * config.difficultyStep

  const reads = optionalNumber(row.historicalReads)
  const historicalBonus = reads && reads > 0
    ? clamp((Math.log10(reads + 1) - 3) * 0.05, 0, config.historicalReadsCap)
    : 0

  const historicalPrice = safeCents(row.historicalPrice)
  const targetAverageCents = optionalNumber(options.targetAverageCents)
  const historicalPriceBonus = historicalPrice && targetAverageCents
    ? clamp(historicalPrice / targetAverageCents - 1, -0.5, 0.5) * config.historicalPriceCap
    : 0

  const weight = tier.multiplier * (1 + platformBonus + influenceBonus + difficultyBonus + historicalBonus + historicalPriceBonus)
  return {
    tierId: tier.id,
    tierLabel: tier.label,
    baseMultiplier: tier.multiplier,
    followersK,
    factors: {
      platformBonus: round2(platformBonus * 100) / 100,
      influenceBonus: round2(influenceBonus * 100) / 100,
      difficultyBonus: round2(difficultyBonus * 100) / 100,
      historicalBonus: round2(historicalBonus * 100) / 100,
      historicalPriceBonus: round2(historicalPriceBonus * 100) / 100
    },
    weight: round2(weight * 10000) / 10000
  }
}

function distributeResidual(rows, residuals, residualCents, priceByKey) {
  if (!residualCents) return
  const sorted = [...residuals].sort((a, b) => b.remainder - a.remainder || b.weight - a.weight)
  const step = residualCents > 0 ? 1 : -1
  let remaining = Math.abs(residualCents)
  let index = 0
  while (remaining > 0 && sorted.length > 0) {
    const row = sorted[index % sorted.length]
    const current = priceByKey.get(row.key)
    const next = current + step
    if (next > 0) {
      priceByKey.set(row.key, next)
      remaining -= 1
    }
    index += 1
    if (index > remaining + sorted.length * 10) break
  }
}

export function suggestPrices(rows, options = {}) {
  if (!Array.isArray(rows) || rows.length === 0) throw Error('请添加博主。')
  validateNames(rows)
  const config = options.config || PRICING_CONFIG
  const included = rows.filter((row) => (row.listType || 'primary') !== 'backup')
  if (included.length === 0) throw Error('请至少添加一位正式名单博主。')

  const targetAverage = options.targetAverageCents != null
    ? Number(options.targetAverageCents)
    : (options.targetAverage != null && options.targetAverage !== '' ? cents(options.targetAverage) : null)
  const targetTotal = options.targetTotalCents != null
    ? Number(options.targetTotalCents)
    : (options.targetTotal != null && options.targetTotal !== '' ? cents(options.targetTotal) : null)
  const effectiveTotal = targetTotal ?? (targetAverage != null ? targetAverage * included.length : null)
  if (!effectiveTotal || effectiveTotal <= 0) throw Error('请填写目标总价或目标均价。')

  const averageTarget = targetAverage ?? Math.round(effectiveTotal / included.length)
  const step = Math.min(
    options.roundToCents ?? config.roundToCents,
    Math.max(100, Math.floor(effectiveTotal / included.length))
  )

  const nextRows = deepClone(rows)
  const includedKeys = new Set(included.map((row) => row.key))
  const lockedRows = nextRows.filter((row) => includedKeys.has(row.key) && row.priceLocked && safeCents(row.price) > 0)
  const lockedKeys = new Set(lockedRows.map((row) => row.key))
  const unlockedRows = nextRows.filter((row) => includedKeys.has(row.key) && !lockedKeys.has(row.key))

  let lockedTotal = 0
  for (const row of lockedRows) lockedTotal += safeCents(row.price)
  const remaining = effectiveTotal - lockedTotal
  if (unlockedRows.length === 0) {
    return {
      rows: nextRows,
      explanations: lockedRows.map((row) => ({
        key: row.key,
        name: row.name,
        priceCents: safeCents(row.price),
        locked: true,
        ...pricingWeight(row, { config, targetAverageCents: averageTarget }),
        reason: `价格已锁定 ${money(safeCents(row.price))}`
      })),
      targetTotalCents: effectiveTotal,
      targetAverageCents: averageTarget,
      achievedTotalCents: lockedTotal
    }
  }
  if (remaining <= 0) throw Error('锁定价格合计已达到或超过目标总额，请提高目标价或解锁部分博主。')

  const weights = unlockedRows.map((row) => ({
    row,
    ...pricingWeight(row, { config, targetAverageCents: averageTarget })
  }))
  const weightSum = weights.reduce((sum, item) => sum + item.weight, 0) || 1
  const priceByKey = new Map()
  for (const row of lockedRows) priceByKey.set(row.key, safeCents(row.price))

  const residuals = []
  let allocated = 0
  for (const item of weights) {
    const raw = remaining * item.weight / weightSum
    const units = Math.max(1, Math.round(raw / step))
    const rounded = units * step
    priceByKey.set(item.row.key, rounded)
    allocated += rounded
    residuals.push({ key: item.row.key, weight: item.weight, remainder: raw - Math.floor(raw / step) * step })
  }

  const residualCents = remaining - allocated
  if (residualCents !== 0) distributeResidual(nextRows, residuals, residualCents, priceByKey)

  for (const row of nextRows) {
    if (includedKeys.has(row.key)) row.price = formatYuan(priceByKey.get(row.key))
  }

  const explanations = included.map((row) => {
    const weight = pricingWeight(row, { config, targetAverageCents: averageTarget })
    const priceCents = priceByKey.get(row.key)
    const locked = lockedKeys.has(row.key)
    const factorText = [
      `梯队 ${weight.tierId}（${weight.tierLabel}，基础系数 ${weight.baseMultiplier}）`,
      `粉丝 ${weight.followersK}K`,
      weight.factors.platformBonus ? `多平台 +${Math.round(weight.factors.platformBonus * 100)}%` : '',
      weight.factors.influenceBonus ? `影响力 ${weight.factors.influenceBonus > 0 ? '+' : ''}${Math.round(weight.factors.influenceBonus * 100)}%` : '',
      weight.factors.difficultyBonus ? `创作难度 ${weight.factors.difficultyBonus > 0 ? '+' : ''}${Math.round(weight.factors.difficultyBonus * 100)}%` : '',
      weight.factors.historicalBonus ? `历史阅读 +${Math.round(weight.factors.historicalBonus * 100)}%` : '',
      weight.factors.historicalPriceBonus ? `历史价格 ${weight.factors.historicalPriceBonus > 0 ? '+' : ''}${Math.round(weight.factors.historicalPriceBonus * 100)}%` : ''
    ].filter(Boolean).join(' · ')
    return {
      key: row.key,
      name: row.name,
      locked,
      priceCents,
      price: formatYuan(priceCents),
      ...weight,
      reason: locked ? `价格已锁定 ${money(priceCents)} · ${factorText}` : factorText
    }
  })

  const achievedTotalCents = included.reduce((sum, row) => sum + (priceByKey.get(row.key) || 0), 0)
  return {
    rows: nextRows,
    explanations,
    targetTotalCents: effectiveTotal,
    targetAverageCents: averageTarget,
    achievedTotalCents
  }
}

export function applyBatchPrice(rows, priceInput, options = {}) {
  const priceCents = typeof priceInput === 'number' ? Math.round(priceInput) : cents(priceInput)
  if (!priceCents) throw Error('批量报价须大于零。')
  const keys = new Set(options.keys || [])
  const tiers = new Set(options.tiers || [])
  const hasKeyFilter = keys.size > 0
  const hasTierFilter = tiers.size > 0
  const skipLocked = options.skipLocked !== false
  return deepClone(rows || []).map((row) => {
    if (skipLocked && row.priceLocked) return row
    if (!options.includeBackup && (row.listType || 'primary') === 'backup' && !hasKeyFilter) return row
    if (hasKeyFilter && !keys.has(row.key)) return row
    if (!hasKeyFilter && hasTierFilter && !tiers.has(row.tier)) return row
    return { ...row, price: formatYuan(priceCents) }
  })
}

export function applyTierPrices(rows, priceByTier = {}, options = {}) {
  const skipLocked = options.skipLocked !== false
  return deepClone(rows || []).map((row) => {
    if (skipLocked && row.priceLocked) return row
    if ((row.listType || 'primary') === 'backup') return row
    const raw = priceByTier[row.tier]
    if (raw == null || String(raw).trim() === '') return row
    const priceCents = typeof raw === 'number' ? Math.round(raw) : cents(raw)
    if (!priceCents) return row
    return { ...row, price: formatYuan(priceCents) }
  })
}

function metricsForRows(rows, settings) {
  try {
    return computeMetrics({ rows, ...settings })
  } catch {
    return null
  }
}

function setPricesFromMap(rows, priceByKey) {
  return deepClone(rows).map((row) => (
    priceByKey.has(row.key) ? { ...row, price: formatYuan(priceByKey.get(row.key)) } : row
  ))
}

function scaleUnlockedToTarget(rows, targetOfferCents, settings) {
  const nextRows = deepClone(rows)
  const included = nextRows.filter((row) => (row.listType || 'primary') !== 'backup')
  const locked = included.filter((row) => row.priceLocked && safeCents(row.price) > 0)
  const unlocked = included.filter((row) => !locked.includes(row))
  const lockedTotal = locked.reduce((sum, row) => sum + safeCents(row.price), 0)
  const currentTotal = included.reduce((sum, row) => sum + (safeCents(row.price) || 0), 0)
  if (targetOfferCents >= currentTotal) return { rows: nextRows, feasible: true, achievedTotal: currentTotal }
  if (unlocked.length === 0) return { rows: nextRows, feasible: false, achievedTotal: currentTotal }
  const available = targetOfferCents - lockedTotal
  if (available <= 0) return { rows: nextRows, feasible: false, achievedTotal: currentTotal }
  const unlockedTotal = unlocked.reduce((sum, row) => sum + (safeCents(row.price) || 0), 0)
  if (unlockedTotal <= 0) return { rows: nextRows, feasible: false, achievedTotal: currentTotal }
  const priceByKey = new Map()
  for (const row of locked) priceByKey.set(row.key, safeCents(row.price))
  let allocated = 0
  for (const row of unlocked) {
    const current = safeCents(row.price) || 0
    const scaled = Math.max(1, Math.floor(current * available / unlockedTotal))
    priceByKey.set(row.key, scaled)
    allocated += scaled
  }
  let residual = available - allocated
  const sorted = [...unlocked].sort((a, b) => (safeCents(b.price) || 0) - (safeCents(a.price) || 0))
  let index = 0
  while (residual !== 0 && sorted.length > 0) {
    const row = sorted[index % sorted.length]
    const next = priceByKey.get(row.key) + (residual > 0 ? 1 : -1)
    if (next > 0) {
      priceByKey.set(row.key, next)
      residual += residual > 0 ? -1 : 1
    }
    index += 1
    if (index > Math.abs(residual) + sorted.length * 20) break
  }
  const result = setPricesFromMap(nextRows, priceByKey)
  const achievedTotal = included.reduce((sum, row) => sum + (priceByKey.get(row.key) || 0), 0)
  const feasible = lockedTotal + unlocked.reduce((sum, row) => sum + (priceByKey.get(row.key) || 0), 0) <= targetOfferCents
    && metricsForRows(result, settings)?.total === targetOfferCents
  return { rows: result, feasible, achievedTotal }
}

export function buildNegotiationOptions(options = {}) {
  const targetOfferCents = Number(options.targetOfferCents)
  if (!Number.isFinite(targetOfferCents) || targetOfferCents <= 0) {
    throw Error('请填写有效的品牌目标总价。')
  }
  const rows = options.rows || []
  const baseSettings = {
    targetProfitRate: options.targetProfitRate,
    minProfitRate: options.minProfitRate,
    minAcceptableOverrideCents: options.minAcceptableOverrideCents ?? null
  }
  const currentMetrics = computeMetrics({ rows, ...baseSettings })
  const currentTotal = currentMetrics.total
  const candidates = Array.isArray(options.candidates) ? options.candidates : []
  const results = []

  const pushOption = (kind, label, description, optionRows, extra = {}) => {
    const metrics = metricsForRows(optionRows, baseSettings)
    const warnings = []
    if (metrics?.belowFloor) warnings.push('低于最低可接受成交价')
    if (metrics?.belowTarget) warnings.push('低于目标利润率')
    results.push({
      kind,
      label,
      description,
      rows: optionRows,
      metrics,
      warnings,
      feasible: extra.feasible !== false,
      requiresManual: Boolean(extra.requiresManual)
    })
  }

  // 1) 保持人数，降低部分博主报价（优先从高价未锁定博主开始降）
  {
    const nextRows = deepClone(rows)
    const included = nextRows.filter((row) => (row.listType || 'primary') !== 'backup')
    let remaining = currentTotal - targetOfferCents
    const touched = []
    if (remaining > 0) {
      const reducible = included
        .filter((row) => !row.priceLocked)
        .sort((a, b) => (safeCents(b.price) || 0) - (safeCents(a.price) || 0))
      for (const row of reducible) {
        if (remaining <= 0) break
        const priceCents = safeCents(row.price) || 0
        const take = Math.min(remaining, Math.max(0, priceCents - 1))
        if (take > 0) {
          row.price = formatYuan(priceCents - take)
          remaining -= take
          touched.push(row.name)
        }
      }
    }
    const feasible = remaining <= 0
    pushOption(
      'reduce_prices',
      '保持人数，降低部分博主报价',
      feasible
        ? (touched.length ? `优先下调未锁定高价博主：${touched.join('、')}` : '当前报价已不高于品牌目标价。')
        : `锁定价格或最低报价限制，仍有 ${money(remaining)} 缺口无法仅靠降价消化。`,
      nextRows,
      { feasible }
    )
  }

  // 2) 保持单价，减少合作人数
  {
    const nextRows = deepClone(rows)
    let total = currentTotal
    const removed = []
    const removable = nextRows
      .filter((row) => (row.listType || 'primary') !== 'backup')
      .sort((a, b) => (safeCents(b.price) || 0) - (safeCents(a.price) || 0))
    const keepAtLeast = 1
    let primaryCount = removable.length
    for (const row of removable) {
      if (total <= targetOfferCents || primaryCount <= keepAtLeast) break
      const price = safeCents(row.price) || 0
      if (row.priceLocked) continue
      const index = nextRows.findIndex((item) => item.key === row.key)
      if (index >= 0) nextRows.splice(index, 1)
      total -= price
      primaryCount -= 1
      removed.push(row.name)
    }
    const feasible = total <= targetOfferCents
    pushOption(
      'reduce_headcount',
      '保持单价，减少合作人数',
      feasible
        ? (removed.length ? `保持单价不变，移除 ${removed.length} 位：${removed.join('、')}，剩余 ${primaryCount} 位。` : '当前报价已不高于品牌目标价。')
        : `受锁定价格或至少保留 1 位博主限制，当前仍需 ${money(total - targetOfferCents)} 才能达到目标价。`,
      nextRows,
      { feasible }
    )
  }

  // 3) 更换部分博主
  {
    const nextRows = deepClone(rows)
    const usedNames = new Set(nextRows.map((row) => String(row.name || '').trim().toLowerCase()))
    const normalizedCandidates = candidates
      .map((row) => ({ ...row, priceCents: safeCents(row.price) }))
      .filter((row) => row.name && row.priceCents > 0 && !usedNames.has(String(row.name).trim().toLowerCase()))
      .sort((a, b) => a.priceCents - b.priceCents)
    let total = currentTotal
    const swapped = []
    const candidatePool = [...normalizedCandidates]
    const expensiveRows = nextRows
      .filter((row) => (row.listType || 'primary') !== 'backup' && !row.priceLocked)
      .sort((a, b) => (safeCents(b.price) || 0) - (safeCents(a.price) || 0))
    for (const row of expensiveRows) {
      if (total <= targetOfferCents || candidatePool.length === 0) break
      const price = safeCents(row.price) || 0
      const candidateIndex = candidatePool.findIndex((item) => item.priceCents < price)
      if (candidateIndex < 0) continue
      const candidate = candidatePool.splice(candidateIndex, 1)[0]
      const rowIndex = nextRows.findIndex((item) => item.key === row.key)
      nextRows[rowIndex] = {
        ...row,
        ...candidate,
        key: newId(),
        listType: 'primary',
        price: formatYuan(candidate.priceCents),
        priceLocked: false,
        recommendation: candidate.recommendation || row.recommendation
      }
      total -= price - candidate.priceCents
      swapped.push(`${row.name} → ${candidate.name}`)
    }
    const feasible = total <= targetOfferCents
    pushOption(
      'swap_bloggers',
      '更换部分博主',
      normalizedCandidates.length === 0
        ? '从花名册选择更低报价的备选博主替换部分高价博主（当前未提供备选报价）。'
        : feasible
          ? (swapped.length ? `已匹配可替换组合：${swapped.join('；')}。` : '现有备选博主报价未能进一步降低总价，可手动调整。')
          : `已尝试替换：${swapped.join('；') || '暂无合适替换'}，仍有 ${money(total - targetOfferCents)} 缺口。`,
      nextRows,
      { feasible, requiresManual: normalizedCandidates.length === 0 || !feasible }
    )
  }

  // 4) 缩减交付内容
  {
    const scaled = scaleUnlockedToTarget(rows, targetOfferCents, baseSettings)
    const discountRate = currentTotal > 0 ? round2((currentTotal - targetOfferCents) / currentTotal * 100) : 0
    const baseDelivery = String(options.deliveryRequirements || '').trim()
    const suggestion = baseDelivery
      ? `${baseDelivery}\n（议价调整：缩减部分分发平台或篇数，对应让利 ${discountRate}%）`
      : `缩减部分分发平台或篇数，对应让利 ${discountRate}%`
    pushOption(
      'reduce_delivery',
      '缩减交付内容',
      scaled.feasible
        ? `保持人数，缩减部分交付范围，并按 ${discountRate}% 调整未锁定博主报价至目标价；需在交付要求中同步写明。`
        : '锁定价格或最低报价限制，无法仅通过缩减交付内容达到目标价。',
      scaled.rows,
      { feasible: scaled.feasible }
    )
    results[results.length - 1].deliverySuggestion = suggestion
  }

  // 5) 提供整包合作优惠
  {
    const scaled = scaleUnlockedToTarget(rows, targetOfferCents, baseSettings)
    const discountRate = currentTotal > 0 ? round2((currentTotal - targetOfferCents) / currentTotal * 100) : 0
    pushOption(
      'package_discount',
      '提供整包合作优惠',
      scaled.feasible
        ? `保持人数和交付内容，全部未锁定博主按比例享受约 ${discountRate}% 整包优惠，总价对齐目标价。`
        : '锁定价格或最低报价限制，无法通过整包优惠达到目标价。',
      scaled.rows,
      { feasible: scaled.feasible }
    )
  }

  return {
    targetOfferCents,
    currentMetrics,
    options: results
  }
}

const BRAND_DELIMITER = /[\s\-_/·]+/g

export function normalizeBrand(value) {
  return String(value || '').trim().toLowerCase().replace(BRAND_DELIMITER, '')
}

export function brandMatches(left, right) {
  const a = normalizeBrand(left)
  const b = normalizeBrand(right)
  if (!a || !b) return false
  if (a === b) return true
  if (a.length < 2 || b.length < 2) return false
  return a.includes(b) || b.includes(a)
}

function splitAuthorNames(value) {
  return String(value || '').split(/[、,，/|]+/).map((name) => name.trim()).filter(Boolean)
}

export function collectPreviousBloggers({ brand, quotes = [], deals = [], reports = [], excludeQuoteId = '' } = {}) {
  if (!normalizeBrand(brand)) return []
  const names = new Set()
  for (const quote of quotes) {
    if (quote.id === excludeQuoteId || !brandMatches(quote.brand, brand)) continue
    for (const row of quote.rows || []) {
      if ((row.listType || 'primary') === 'primary' && String(row.name || '').trim()) names.add(String(row.name).trim())
    }
  }
  const matchedDeals = deals.filter((deal) => brandMatches(deal.brand, brand))
  const dealKeys = new Set()
  for (const deal of matchedDeals) {
    if (deal.id) dealKeys.add(String(deal.id).toLowerCase())
    if (deal.reportCooperationId) dealKeys.add(String(deal.reportCooperationId).toLowerCase())
  }
  for (const report of reports) {
    if (!dealKeys.has(String(report.cooperationId || '').toLowerCase())) continue
    for (const name of splitAuthorNames(report.author)) names.add(name)
    for (const section of report.authorSections || []) {
      if (section?.author) names.add(String(section.author).trim())
      if (section?.name) names.add(String(section.name).trim())
    }
  }
  return [...names].filter(Boolean)
}

export function getBloggerHistory(name, { quotes = [], reports = [], excludeQuoteId = '' } = {}) {
  const target = String(name || '').trim().toLowerCase()
  if (!target) return { cooperationCount: 0, totalReads: 0, averageReads: null, lastReads: null, lastPrice: '', lastQuoteAt: '' }
  const matchedReports = []
  for (const report of reports) {
    const authors = [
      ...splitAuthorNames(report.author),
      ...(report.authorSections || []).flatMap((section) => [section?.author, section?.name].filter(Boolean))
    ].map((item) => String(item).trim().toLowerCase())
    if (authors.includes(target) || authors.some((item) => item && (item.includes(target) || target.includes(item)))) {
      matchedReports.push(report)
    }
  }
  const readsList = matchedReports.map((report) => Number(report.stats?.reads) || 0).filter((value) => value > 0)
  const totalReads = readsList.reduce((sum, value) => sum + value, 0)
  const averageReads = readsList.length ? Math.round(totalReads / readsList.length) : null
  const lastReads = readsList.length ? readsList[readsList.length - 1] : null

  let lastPrice = ''
  let lastQuoteAt = ''
  for (const quote of quotes) {
    if (quote.id === excludeQuoteId) continue
    for (const row of quote.rows || []) {
      if (String(row.name || '').trim().toLowerCase() !== target) continue
      const at = quote.updatedAt || quote.createdAt || ''
      if (!lastQuoteAt || at > lastQuoteAt) {
        lastQuoteAt = at
        lastPrice = row.price || ''
      }
    }
  }
  return {
    cooperationCount: matchedReports.length,
    totalReads,
    averageReads,
    lastReads,
    lastPrice,
    lastQuoteAt
  }
}

export function buildBrandHistory({ brand, quotes = [], deals = [], reports = [], excludeQuoteId = '' } = {}) {
  const matchedQuotes = quotes
    .filter((quote) => quote.id !== excludeQuoteId && brandMatches(quote.brand, brand))
    .map((quote) => {
      const rounds = quote.rounds || []
      const firstRound = rounds[0] || null
      const finalRound = rounds.length ? rounds[rounds.length - 1] : null
      const dealRound = [...rounds].reverse().find((round) => round.dealTotal) || null
      const firstTotal = firstRound?.metrics?.total ?? null
      const finalTotal = dealRound?.dealTotal ?? finalRound?.metrics?.total ?? null
      return {
        id: quote.id,
        brand: quote.brand,
        product: quote.product || '',
        batch: quote.batch || '',
        status: quote.status || 'draft',
        updatedAt: quote.updatedAt || quote.createdAt || '',
        roster: (quote.rows || [])
          .filter((row) => (row.listType || 'primary') === 'primary')
          .map((row) => row.name),
        roundsCount: rounds.length,
        firstTotal,
        finalTotal,
        concession: firstTotal != null && finalTotal != null ? firstTotal - finalTotal : null,
        concessionRate: firstTotal && finalTotal != null ? round2((firstTotal - finalTotal) / firstTotal * 100) : null,
        averagePrice: finalRound?.metrics?.average ?? null,
        profit: dealRound?.final?.grossProfit ?? finalRound?.metrics?.grossProfit ?? null,
        marginRate: dealRound?.final?.marginRate ?? finalRound?.metrics?.marginRate ?? null
      }
    })

  const matchedDeals = deals.filter((deal) => (
    brandMatches(deal.brand, brand)
    || matchedQuotes.some((quote) => quote.id && quotes.find((item) => item.id === quote.id)?.linkedDealId === deal.id)
  ))
  const dealKeys = new Set()
  for (const deal of matchedDeals) {
    if (deal.id) dealKeys.add(String(deal.id).toLowerCase())
    if (deal.reportCooperationId) dealKeys.add(String(deal.reportCooperationId).toLowerCase())
  }
  for (const quote of quotes) {
    if (quote.id === excludeQuoteId || !brandMatches(quote.brand, brand)) continue
    if (quote.linkedDealId) dealKeys.add(String(quote.linkedDealId).toLowerCase())
  }
  const matchedReports = reports.filter((report) => dealKeys.has(String(report.cooperationId || '').toLowerCase()))
  const previousBloggers = collectPreviousBloggers({ brand, quotes, deals, reports, excludeQuoteId })

  return {
    brand,
    quotes: matchedQuotes,
    deals: matchedDeals,
    reports: matchedReports,
    previousBloggers,
    summary: {
      quoteCount: matchedQuotes.length,
      dealCount: matchedDeals.length,
      reportCount: matchedReports.length,
      totalReads: matchedReports.reduce((sum, report) => sum + (Number(report.stats?.reads) || 0), 0),
      wonCount: matchedQuotes.filter((quote) => quote.status === 'won').length
    }
  }
}

export function quoteText(form) {
  const { total, average, count } = summarize(form.rows || [])
  const rows = (form.rows || []).filter((row) => (row.listType || 'primary') !== 'backup')
  return [
    `${String(form.brand || '').trim()} · 博主联盟合作报价`,
    String(form.deliveryRequirements || form.scope || '').trim(),
    ...rows.map((row) => `${String(row.name || '').trim()}  ${money(safeCents(row.price))}`),
    `${count} 位，均价 ${money(average)}，合计 ${money(total)}`
  ].filter(Boolean).join('\n')
}
