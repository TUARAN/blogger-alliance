import {
  cents,
  computeMetrics,
  formatPercent,
  money,
  safeMetrics,
  statusText
} from './quotes.js'

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function primaryRows(rows) {
  return (rows || []).filter((row) => (row.listType || 'primary') !== 'backup')
}

function backupRows(rows) {
  return (rows || []).filter((row) => (row.listType || 'primary') === 'backup')
}

function resolveRows(record, round) {
  return round?.rows || record?.rows || []
}

function resolveMetrics(record, round) {
  if (round?.metrics) return round.metrics
  let overrideCents = null
  if (record?.minAcceptableTotal != null && String(record.minAcceptableTotal).trim() !== '') {
    try {
      overrideCents = cents(record.minAcceptableTotal)
    } catch {
      overrideCents = null
    }
  }
  return safeMetrics({
    rows: resolveRows(record, round),
    brandOfferTotal: round?.brandOfferTotal ?? record?.brandOffer,
    targetProfitRate: record?.targetProfitRate,
    minProfitRate: record?.minProfitRate,
    minAcceptableOverrideCents: overrideCents
  })
}

function priceText(row) {
  if (row?.priceCents != null) return money(row.priceCents)
  if (row?.price == null || String(row.price).trim() === '') return '待定'
  try {
    return money(cents(row.price))
  } catch {
    return '待定'
  }
}

function rowPublicView(row) {
  return {
    name: String(row.name || '').trim(),
    followers: row.followers || (row.followersK ? `${row.followersK}K` : ''),
    primaryPlatform: row.primaryPlatform || (row.platforms || [])[0] || '',
    specialties: Array.isArray(row.specialties) ? row.specialties : [],
    advantages: Array.isArray(row.advantages) ? row.advantages : [],
    recommendation: row.recommendation || '',
    suggestedDirection: row.suggestedDirection || '',
    price: String(row.price ?? '').trim()
  }
}

function safeCentsOrNull(value) {
  if (value == null || String(value).trim() === '') return null
  try {
    return cents(value)
  } catch {
    return null
  }
}

function rowInternalView(row) {
  const price = safeCentsOrNull(row.price)
  const cost = safeCentsOrNull(row.cost)
  const grossProfit = price != null && cost != null ? price - cost : null
  const marginRate = grossProfit != null && price > 0
    ? Math.round(grossProfit / price * 10000) / 100
    : null
  return {
    ...rowPublicView(row),
    tier: row.tier || '',
    listType: row.listType || 'primary',
    priceCents: price,
    cost: row.cost ?? '',
    costCents: cost,
    grossProfitCents: grossProfit,
    marginRate,
    priceLocked: Boolean(row.priceLocked),
    influenceLevel: row.influenceLevel,
    difficultyLevel: row.difficultyLevel,
    historicalReads: row.historicalReads,
    historicalPrice: row.historicalPrice || '',
    previouslyCooperated: Boolean(row.previouslyCooperated)
  }
}

export function buildPublicQuotePayload(record, round = null) {
  const rows = primaryRows(resolveRows(record, round))
  const metrics = resolveMetrics(record, round)
  return {
    brand: String(record?.brand || '').trim(),
    product: String(record?.product || '').trim(),
    batch: String(record?.batch || '').trim(),
    platforms: Array.isArray(round?.platforms) ? round.platforms : (record?.platforms || []),
    contentFormats: Array.isArray(round?.contentFormats) ? round.contentFormats : (record?.contentFormats || []),
    deliveryRequirements: String(round?.deliveryRequirements ?? record?.deliveryRequirements ?? '').trim(),
    publishDate: record?.publishDate || '',
    validUntil: record?.validUntil || '',
    rows: rows.map(rowPublicView),
    summary: {
      count: metrics.ok === false ? rows.length : metrics.count,
      averageCents: metrics.ok === false ? null : metrics.average,
      totalCents: metrics.ok === false ? null : metrics.total
    }
  }
}

export function buildInternalQuotePayload(record, round = null) {
  const publicPayload = buildPublicQuotePayload(record, round)
  const rows = resolveRows(record, round)
  const metrics = resolveMetrics(record, round)
  return {
    ...publicPayload,
    rows: primaryRows(rows).map(rowInternalView),
    backupRows: backupRows(rows).map(rowInternalView),
    metrics,
    internalNotes: String(record?.internalNotes || '').trim(),
    linkedDealId: String(record?.linkedDealId || '').trim(),
    status: statusText(record),
    targetProfitRate: record?.targetProfitRate ?? null,
    minProfitRate: record?.minProfitRate ?? null,
    negotiationHistory: (record?.rounds || []).map((item) => ({
      id: item.id,
      at: item.at,
      actionId: item.actionId,
      action: item.action,
      note: item.note || '',
      totalCents: item.metrics?.total ?? null,
      costCents: item.metrics?.cost ?? null,
      grossProfitCents: item.metrics?.grossProfit ?? null,
      marginRate: item.metrics?.marginRate ?? null,
      brandOfferTotalCents: item.brandOfferTotal ?? null,
      dealTotalCents: item.dealTotal ?? null,
      final: item.final || null,
      deliveryRequirements: item.deliveryRequirements || ''
    }))
  }
}

export function buildWechatMessage(record, round = null) {
  const payload = buildPublicQuotePayload(record, round)
  const lines = []
  const title = [payload.brand, payload.product].filter(Boolean).join(' × ')
  lines.push(`【${title || '博主联盟合作报价'}】`)
  lines.push(`${payload.brand || '合作方'}您好，以下是博主联盟本轮合作建议：`)
  if (payload.batch) lines.push(`合作批次：${payload.batch}`)
  if (payload.platforms.length) lines.push(`合作平台：${payload.platforms.join(' / ')}`)
  if (payload.contentFormats.length) lines.push(`内容形式：${payload.contentFormats.join(' / ')}`)
  if (payload.deliveryRequirements) lines.push(`交付要求：${payload.deliveryRequirements}`)
  if (payload.rows.length) {
    lines.push('推荐博主与报价：')
    payload.rows.forEach((row, index) => {
      const meta = [
        row.followers,
        row.primaryPlatform,
        row.specialties.slice(0, 2).join('/')
      ].filter(Boolean).join(' · ')
      const direction = row.suggestedDirection ? `，建议方向：${row.suggestedDirection}` : ''
      lines.push(`${index + 1}. ${row.name}${meta ? `（${meta}）` : ''}${direction} — ${priceText(row)}`)
    })
  }
  lines.push(`共 ${payload.summary.count} 位，平均 ${money(payload.summary.averageCents)}，合计 ${money(payload.summary.totalCents)}。`)
  if (payload.validUntil) lines.push(`本报价有效期至 ${payload.validUntil}。`)
  lines.push('如需调整合作人数、博主组合或交付范围，我们可以再补充新版方案。')
  return lines.join('\n')
}

function renderSummaryCards(payload, version) {
  const metrics = payload.metrics
  const summary = payload.summary
  const cards = [
    `<div class="card"><span>正式名单</span><strong>${escapeHtml(summary.count)} 位</strong></div>`,
    `<div class="card"><span>平均报价</span><strong>${escapeHtml(money(summary.averageCents))}</strong></div>`,
    `<div class="card"><span>报价总额</span><strong>${escapeHtml(money(summary.totalCents))}</strong></div>`
  ]
  if (version === 'internal') {
    cards.push(`<div class="card"><span>采购总成本</span><strong>${escapeHtml(metrics.ok === false || metrics.cost == null ? '成本待补齐' : money(metrics.cost))}</strong></div>`)
    cards.push(`<div class="card"><span>预计毛利</span><strong>${escapeHtml(metrics.ok === false || metrics.grossProfit == null ? '待测算' : money(metrics.grossProfit))}</strong></div>`)
    cards.push(`<div class="card"><span>预计毛利率</span><strong>${escapeHtml(formatPercent(metrics.marginRate))}</strong></div>`)
    cards.push(`<div class="card"><span>最低可接受成交价</span><strong>${escapeHtml(money(metrics.minAcceptableTotal))}</strong></div>`)
    cards.push(`<div class="card"><span>当前剩余议价空间</span><strong>${escapeHtml(money(metrics.remainingRoom))}</strong></div>`)
  }
  return cards.join('')
}

function renderRowsTable(rows, version) {
  if (!rows.length) return '<p class="muted">暂无正式名单。</p>'
  const header = version === 'internal'
    ? '<tr><th>#</th><th>博主</th><th>粉丝</th><th>主平台</th><th>擅长方向</th><th>优势与推荐理由</th><th>建议创作方向</th><th>报价</th><th>采购成本</th><th>单毛利</th><th>梯队</th></tr>'
    : '<tr><th>#</th><th>博主</th><th>粉丝</th><th>主平台</th><th>擅长方向</th><th>优势与推荐理由</th><th>建议创作方向</th><th>单人报价</th></tr>'
  const body = rows.map((row, index) => {
    const advantages = [...(row.advantages || []), row.recommendation].filter(Boolean).join('；')
    const common = `<td>${index + 1}</td><td>${escapeHtml(row.name)}</td><td>${escapeHtml(row.followers)}</td><td>${escapeHtml(row.primaryPlatform)}</td><td>${escapeHtml((row.specialties || []).join('、'))}</td><td>${escapeHtml(advantages)}</td><td>${escapeHtml(row.suggestedDirection)}</td><td>${escapeHtml(priceText(row))}</td>`
    if (version === 'internal') {
      const cost = row.costCents == null ? '待定' : money(row.costCents)
      const profit = row.grossProfitCents == null ? '待测算' : money(row.grossProfitCents)
      return `<tr>${common}<td>${escapeHtml(cost)}</td><td>${escapeHtml(profit)}</td><td>${escapeHtml(row.tier || '—')}</td></tr>`
    }
    return `<tr>${common}</tr>`
  }).join('')
  return `<table><thead>${header}</thead><tbody>${body}</tbody></table>`
}

function renderRoundsTable(rounds) {
  if (!rounds.length) return '<p class="muted">暂无议价记录。</p>'
  const rows = rounds.map((round, index) => {
    const metrics = round.metrics || {}
    const final = round.final || null
    const amount = final?.total ?? round.dealTotal ?? round.brandOfferTotal ?? metrics.total
    return `<tr>
      <td>${index + 1}</td>
      <td>${escapeHtml(new Date(round.at).toLocaleString('zh-CN'))}</td>
      <td>${escapeHtml(round.action || round.actionId || '')}</td>
      <td>${escapeHtml(metrics.count ?? '')}</td>
      <td>${escapeHtml(money(metrics.total))}</td>
      <td>${escapeHtml(money(metrics.brandOfferTotal))}</td>
      <td>${escapeHtml(money(metrics.cost))}</td>
      <td>${escapeHtml(money(final?.grossProfit ?? metrics.grossProfit))}</td>
      <td>${escapeHtml(formatPercent(final?.marginRate ?? metrics.marginRate))}</td>
      <td>${escapeHtml(money(round.dealTotal ?? round.brandOfferTotal ?? amount))}</td>
      <td>${escapeHtml(round.note || '')}</td>
    </tr>`
  }).join('')
  return `<table><thead><tr><th>#</th><th>时间</th><th>动作</th><th>人数</th><th>当时报价</th><th>品牌还价</th><th>成本</th><th>毛利</th><th>毛利率</th><th>成交/目标</th><th>沟通备注（内部）</th></tr></thead><tbody>${rows}</tbody></table>`
}

export function buildQuoteDocumentHtml(record, version = 'brand', round = null) {
  const isInternal = version === 'internal'
  const payload = isInternal ? buildInternalQuotePayload(record, round) : buildPublicQuotePayload(record, round)
  const rows = payload.rows
  const title = [payload.brand, payload.product].filter(Boolean).join(' × ') || '合作报价'
  const versionLabel = isInternal ? '联盟内部版 · 严禁外发' : '品牌方版本'
  const backupSection = isInternal && payload.backupRows?.length
    ? `<h2>备选名单</h2>${renderRowsTable(payload.backupRows, 'internal')}`
    : ''
  const historySection = isInternal
    ? `<h2>议价历史</h2>${renderRoundsTable(record?.rounds || [])}`
    : ''
  const notesSection = isInternal && payload.internalNotes
    ? `<h2>内部备注</h2><p class="notes">${escapeHtml(payload.internalNotes).replace(/\n/g, '<br>')}</p>`
    : ''
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(title)} - ${escapeHtml(versionLabel)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; line-height: 1.6; font-size: 12px; }
    .page { max-width: 1100px; margin: 0 auto; }
    .eyebrow { color: ${isInternal ? '#b91c1c' : '#4338ca'}; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
    h1 { margin: 6px 0 4px; font-size: 22px; line-height: 1.3; }
    h2 { margin: 20px 0 8px; font-size: 15px; }
    .meta { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 10px 0; color: #475569; font-size: 12px; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; margin: 14px 0; }
    .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; background: #f8fafc; }
    .card span { display: block; color: #64748b; font-size: 11px; }
    .card strong { display: block; margin-top: 3px; font-size: 15px; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; }
    th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-size: 11px; color: #334155; }
    td { font-size: 11px; }
    .notes { white-space: normal; border: 1px solid #fde68a; background: #fffbeb; border-radius: 8px; padding: 10px; }
    .muted { color: #94a3b8; }
    @media print { .page { max-width: none; } }
  </style>
</head>
<body>
  <main class="page">
    <div class="eyebrow">${isInternal ? '联盟内部报价 · 严禁外发' : '博主联盟商务报价'}</div>
    <h1>${escapeHtml(title)}</h1>
    <div class="meta">
      ${payload.batch ? `<span>合作批次：${escapeHtml(payload.batch)}</span>` : ''}
      ${payload.platforms.length ? `<span>合作平台：${escapeHtml(payload.platforms.join(' / '))}</span>` : ''}
      ${payload.contentFormats.length ? `<span>内容形式：${escapeHtml(payload.contentFormats.join(' / '))}</span>` : ''}
      ${payload.publishDate ? `<span>预计发布：${escapeHtml(payload.publishDate)}</span>` : ''}
      ${payload.validUntil ? `<span>报价有效期：${escapeHtml(payload.validUntil)}</span>` : ''}
      ${isInternal ? `<span>状态：${escapeHtml(payload.status)}</span>` : ''}
      ${isInternal && payload.linkedDealId ? `<span>关联台账：${escapeHtml(payload.linkedDealId)}</span>` : ''}
    </div>
    ${payload.deliveryRequirements ? `<p>交付要求：${escapeHtml(payload.deliveryRequirements)}</p>` : ''}
    <section class="cards">${renderSummaryCards(payload, version)}</section>
    <h2>正式名单与报价</h2>
    ${renderRowsTable(rows, version)}
    ${backupSection}
    ${historySection}
    ${notesSection}
  </main>
</body>
</html>`
}

export function buildQuoteExcelHtml(record, version = 'brand', round = null) {
  const isInternal = version === 'internal'
  const payload = isInternal ? buildInternalQuotePayload(record, round) : buildPublicQuotePayload(record, round)
  const rows = payload.rows
  const metrics = payload.metrics
  const rowHeader = isInternal
    ? '<tr><th>序号</th><th>博主</th><th>粉丝量</th><th>主平台</th><th>擅长方向</th><th>个人优势及推荐理由</th><th>建议创作方向</th><th>单人报价</th><th>采购成本</th><th>单毛利</th><th>名单类型</th><th>梯队</th></tr>'
    : '<tr><th>序号</th><th>博主</th><th>粉丝量</th><th>主平台</th><th>擅长方向</th><th>个人优势及推荐理由</th><th>建议创作方向</th><th>单人报价</th></tr>'
  const rowHtml = rows.map((row, index) => {
    const advantages = [...(row.advantages || []), row.recommendation].filter(Boolean).join('；')
    const common = `<td>${index + 1}</td><td>${escapeHtml(row.name)}</td><td>${escapeHtml(row.followers)}</td><td>${escapeHtml(row.primaryPlatform)}</td><td>${escapeHtml((row.specialties || []).join('、'))}</td><td>${escapeHtml(advantages)}</td><td>${escapeHtml(row.suggestedDirection)}</td><td>${escapeHtml(priceText(row))}</td>`
    if (isInternal) {
      return `<tr>${common}<td>${escapeHtml(row.costCents == null ? '待定' : money(row.costCents))}</td><td>${escapeHtml(row.grossProfitCents == null ? '待测算' : money(row.grossProfitCents))}</td><td>正式</td><td>${escapeHtml(row.tier || '')}</td></tr>`
    }
    return `<tr>${common}</tr>`
  }).join('')
  const backupHtml = isInternal && payload.backupRows?.length
    ? `<h2>备选名单</h2><table><tbody>${payload.backupRows.map((row, index) => `<tr><td>${index + 1}</td><td>${escapeHtml(row.name)}</td><td>${escapeHtml(row.followers)}</td><td>${escapeHtml(row.primaryPlatform)}</td><td>${escapeHtml((row.specialties || []).join('、'))}</td><td>${escapeHtml(priceText(row))}</td><td>${escapeHtml(row.costCents == null ? '待定' : money(row.costCents))}</td></tr>`).join('')}</tbody></table>`
    : ''
  const summaryRows = [
    ['正式名单人数', `${payload.summary.count} 位`],
    ['平均报价', money(payload.summary.averageCents)],
    ['报价总额', money(payload.summary.totalCents)],
    ...(isInternal ? [
      ['采购总成本', metrics.ok === false || metrics.cost == null ? '成本待补齐' : money(metrics.cost)],
      ['预计毛利', metrics.ok === false || metrics.grossProfit == null ? '待测算' : money(metrics.grossProfit)],
      ['预计毛利率', formatPercent(metrics.marginRate)],
      ['最低可接受成交价', money(metrics.minAcceptableTotal)],
      ['当前剩余议价空间', money(metrics.remainingRoom)],
      ['目标利润率', formatPercent(metrics.targetProfitRate)],
      ['最低利润率', formatPercent(metrics.minProfitRate)]
    ] : [])
  ].map(([label, value]) => `<tr><td>${escapeHtml(label)}</td><td>${escapeHtml(value)}</td></tr>`).join('')
  const roundsHtml = isInternal
    ? `<h2>议价历史</h2><table><tr><th>轮次</th><th>时间</th><th>动作</th><th>当时报价</th><th>品牌还价</th><th>成交总价</th><th>成本</th><th>毛利</th><th>备注（内部）</th></tr>${(record?.rounds || []).map((item, index) => `<tr><td>${index + 1}</td><td>${escapeHtml(new Date(item.at).toLocaleString('zh-CN'))}</td><td>${escapeHtml(item.action || '')}</td><td>${escapeHtml(money(item.metrics?.total))}</td><td>${escapeHtml(money(item.brandOfferTotal))}</td><td>${escapeHtml(money(item.dealTotal))}</td><td>${escapeHtml(money(item.metrics?.cost))}</td><td>${escapeHtml(money(item.final?.grossProfit ?? item.metrics?.grossProfit))}</td><td>${escapeHtml(item.note || '')}</td></tr>`).join('')}</table>`
    : ''
  const notesHtml = isInternal && payload.internalNotes
    ? `<h2>内部备注</h2><p>${escapeHtml(payload.internalNotes).replace(/\n/g, '<br>')}</p>`
    : ''
  const title = [payload.brand, payload.product].filter(Boolean).join(' × ') || '合作报价'
  return `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>${escapeHtml(title)} - ${isInternal ? '内部版' : '品牌版'}</title></head>
<body>
  <h1>${escapeHtml(title)} · ${isInternal ? '联盟内部版' : '品牌方报价'}</h1>
  <p>合作批次：${escapeHtml(payload.batch || '—')} · 平台：${escapeHtml(payload.platforms.join(' / ') || '—')} · 内容形式：${escapeHtml(payload.contentFormats.join(' / ') || '—')} · 有效期：${escapeHtml(payload.validUntil || '—')}</p>
  <p>交付要求：${escapeHtml(payload.deliveryRequirements || '—')}</p>
  <h2>汇总</h2>
  <table>${summaryRows}</table>
  <h2>正式名单</h2>
  <table><thead>${rowHeader}</thead><tbody>${rowHtml || '<tr><td colspan="12">暂无名单</td></tr>'}</tbody></table>
  ${backupHtml}
  ${roundsHtml}
  ${notesHtml}
</body>
</html>`
}

function slugifyBrand(value) {
  return String(value || '').trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function buildLedgerDraft(record, round = null) {
  const rows = primaryRows(resolveRows(record, round))
  const brand = String(record?.brand || '').trim()
  const service = (record?.contentFormats || []).join('/') || '博主推广'
  const now = new Date()
  const updatedAt = `${now.getFullYear()}.${now.getMonth() + 1}.${now.getDate()}`
  const remarkParts = [
    record?.product ? `产品：${record.product}` : '',
    record?.batch ? `批次：${record.batch}` : '',
    rows.length ? `合作博主 ${rows.length} 位` : ''
  ].filter(Boolean)
  return {
    id: `${slugifyBrand(brand) || 'brand'}-${slugifyBrand(service) || 'cooperation'}-1`,
    brand,
    service,
    progress: record?.status === 'won' ? '已成交，待执行' : '沟通中',
    remark: remarkParts.join('；'),
    category: '',
    referrer: '',
    owner: '',
    updatedAt,
    reportCooperationId: '',
    muted: false,
    settlement: null
  }
}

export function quoteExportFileName(record, version = 'brand', extension = 'pdf') {
  const safeBrand = String(record?.brand || 'quote').trim().replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40) || 'quote'
  const date = new Date().toISOString().slice(0, 10)
  return `${safeBrand}-${version === 'internal' ? 'internal' : 'brand'}-${date}.${extension}`
}

export { computeMetrics }
