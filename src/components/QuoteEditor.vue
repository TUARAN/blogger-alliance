<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { bloggersData } from '../data/bloggerInfo.js'
import QuoteRoundHistory from './QuoteRoundHistory.vue'
import {
  PRICING_CONFIG,
  ROUND_ACTIONS,
  applyBatchPrice,
  applyTierPrices,
  buildBrandHistory,
  buildNegotiationOptions,
  cents,
  effectiveStatus,
  formatPercent,
  formatYuan,
  getBloggerHistory,
  money,
  parseFollowers,
  pricingWeight,
  rowFromBlogger,
  safeMetrics,
  statusText,
  suggestPrices
} from '../utils/quotes.js'
import {
  buildLedgerDraft,
  buildQuoteDocumentHtml,
  buildQuoteExcelHtml,
  buildWechatMessage,
  quoteExportFileName
} from '../utils/quoteExports.js'

const props = defineProps({
  initialRecord: { type: Object, required: true },
  records: { type: Array, default: () => [] },
  deals: { type: Array, default: () => [] },
  reports: { type: Array, default: () => [] },
  busy: { type: Boolean, default: false },
  persistDraft: { type: Function, required: true },
  persistRound: { type: Function, required: true }
})

const emit = defineEmits(['back', 'duplicate'])

const savedRecord = ref(props.initialRecord)
const draft = ref(JSON.parse(JSON.stringify(props.initialRecord)))
const message = ref('')
const errorMessage = ref('')
const localBusy = ref(false)
const locked = computed(() => ['won', 'cancelled'].includes(savedRecord.value.status))
const working = computed(() => props.busy || localBusy.value)

const rosterSearch = ref('')
const rosterPlatform = ref('all')
const rosterFollowers = ref('all')
const rosterSpecialty = ref('all')
const replacingRowKey = ref('')
const selectedKeys = reactive(new Set())

const batchPrice = ref('')
const batchCost = ref('')
const tierPrices = reactive({ A: '', B: '', C: '', D: '' })
const pricingMode = ref('average')
const pricingTarget = ref('')
const pricingSuggestion = ref(null)
const pricingError = ref('')

const roundAction = ref((savedRecord.value.rounds || []).length ? 'revise_quote' : 'initial_quote')
const roundNote = ref('')
const negotiationTarget = ref(draft.value.brandOffer || '')
const negotiationResult = ref(null)
const negotiationError = ref('')
const preview = ref(null)

const PLATFORM_OPTIONS = ['掘金', 'CSDN', '公众号', '知乎', '头条', '51CTO', '小红书', 'GitHub', '微博']

const previousNames = computed(() => new Set(
  buildBrandHistory({
    brand: draft.value.brand,
    quotes: props.records,
    deals: props.deals,
    reports: props.reports,
    excludeQuoteId: savedRecord.value.id
  }).previousBloggers.map((name) => name.toLowerCase())
))

const brandHistory = computed(() => buildBrandHistory({
  brand: draft.value.brand,
  quotes: props.records,
  deals: props.deals,
  reports: props.reports,
  excludeQuoteId: savedRecord.value.id
}))

const bloggerHistoryMap = computed(() => {
  const map = new Map()
  for (const blogger of bloggersData) {
    map.set(blogger.name, getBloggerHistory(blogger.name, {
      quotes: props.records,
      reports: props.reports,
      excludeQuoteId: savedRecord.value.id
    }))
  }
  return map
})

const bloggersWithMeta = computed(() => bloggersData.map((blogger) => {
  const platforms = [...new Set((blogger.socialAccounts || []).map((account) => String(account.platform || '').split(/[：:]/)[0].trim()).filter(Boolean))]
  const specialties = blogger.expandedContent?.specialties || []
  const followers = parseFollowers(blogger.followers)
  const followersK = Math.round(followers / 100) / 10
  return {
    ...blogger,
    platforms,
    specialties,
    primaryPlatform: platforms[0] || '',
    followersCount: followers,
    followersK,
    history: bloggerHistoryMap.value.get(blogger.name) || { cooperationCount: 0 }
  }
}))

const platformOptions = computed(() => {
  const set = new Set(PLATFORM_OPTIONS)
  for (const blogger of bloggersWithMeta.value) for (const platform of blogger.platforms) set.add(platform)
  return [...set].filter(Boolean)
})

const specialtyOptions = computed(() => {
  const set = new Set()
  for (const blogger of bloggersWithMeta.value) for (const item of blogger.specialties) set.add(item)
  return [...set].filter(Boolean).sort((a, b) => a.localeCompare(b, 'zh-CN'))
})

const existingNames = computed(() => new Set(draft.value.rows.map((row) => String(row.name || '').trim().toLowerCase())))

const filteredBloggers = computed(() => {
  const query = rosterSearch.value.trim().toLowerCase()
  return bloggersWithMeta.value.filter((blogger) => {
    if (query) {
      const blob = [blogger.name, blogger.introduction, ...blogger.specialties, ...blogger.platforms].join(' ').toLowerCase()
      if (!blob.includes(query)) return false
    }
    if (rosterPlatform.value !== 'all' && !blogger.platforms.includes(rosterPlatform.value)) return false
    if (rosterSpecialty.value !== 'all' && !blogger.specialties.includes(rosterSpecialty.value)) return false
    const f = blogger.followersCount / 1000
    if (rosterFollowers.value === '0-5' && !(f < 5)) return false
    if (rosterFollowers.value === '5-10' && !(f >= 5 && f < 10)) return false
    if (rosterFollowers.value === '10-30' && !(f >= 10 && f < 30)) return false
    if (rosterFollowers.value === '30+' && !(f >= 30)) return false
    return true
  })
})

function optionalCents(value) {
  if (value == null || String(value).trim() === '') return null
  try {
    return cents(value)
  } catch {
    return null
  }
}

const metrics = computed(() => safeMetrics({
  rows: draft.value.rows,
  brandOfferTotal: draft.value.brandOffer,
  targetProfitRate: draft.value.targetProfitRate,
  minProfitRate: draft.value.minProfitRate,
  minAcceptableOverrideCents: optionalCents(draft.value.minAcceptableTotal)
}))

const primaryRows = computed(() => draft.value.rows.filter((row) => (row.listType || 'primary') !== 'backup'))
const backupRows = computed(() => draft.value.rows.filter((row) => (row.listType || 'primary') === 'backup'))
const statusLabel = computed(() => statusText(savedRecord.value))
const statusCode = computed(() => effectiveStatus(savedRecord.value))

const candidateRows = computed(() => {
  const average = metrics.value.ok ? metrics.value.average : 0
  if (!average) return []
  return bloggersWithMeta.value
    .filter((blogger) => !existingNames.value.has(blogger.name.toLowerCase()))
    .map((blogger) => {
      const row = rowFromBlogger(blogger, {
        historicalReads: blogger.history.averageReads,
        historicalPrice: blogger.history.lastPrice,
        previouslyCooperated: previousNames.value.has(blogger.name.toLowerCase())
      })
      if (row.historicalPrice) {
        row.price = row.historicalPrice
      } else {
        const weight = pricingWeight(row, { targetAverageCents: average })
        const estimated = Math.max(100, Math.round(average * weight.weight / 1.05 / 100) * 100)
        row.price = formatYuan(estimated)
      }
      row.cost = ''
      return row
    })
})

const negotiationActions = ROUND_ACTIONS.filter((action) => action.id !== 'expire')

watch(() => draft.value.brandOffer, (value) => {
  if (value && !negotiationTarget.value) negotiationTarget.value = value
})

function notify(text, isError = false) {
  if (isError) {
    errorMessage.value = text
    message.value = ''
  } else {
    message.value = text
    errorMessage.value = ''
  }
}

function clearStatus() {
  message.value = ''
  errorMessage.value = ''
}

function parseList(value) {
  return String(value || '').split(/[、,，;；\n]+/).map((item) => item.trim()).filter(Boolean)
}

function updateListField(field, event) {
  draft.value[field] = parseList(event.target.value)
}

function addBlogger(blogger, listType = 'primary') {
  if (locked.value) return
  if (replacingRowKey.value) {
    replaceRow(replacingRowKey.value, blogger)
    return
  }
  if (existingNames.value.has(blogger.name.toLowerCase())) {
    notify(`${blogger.name} 已在名单中。`, true)
    return
  }
  const history = bloggerHistoryMap.value.get(blogger.name) || {}
  const row = rowFromBlogger(blogger, {
    listType,
    historicalReads: history.averageReads,
    historicalPrice: history.lastPrice,
    previouslyCooperated: previousNames.value.has(blogger.name.toLowerCase())
  })
  draft.value.rows.push(row)
  clearStatus()
}

function addCustomRow(listType = 'primary') {
  if (locked.value) return
  draft.value.rows.push({
    key: crypto.randomUUID ? crypto.randomUUID() : `row-${Date.now()}`,
    name: '',
    followers: '',
    followersK: 0,
    platforms: [],
    primaryPlatform: '',
    specialties: [],
    advantages: [],
    recommendation: '',
    suggestedDirection: '',
    listType,
    tier: 'C',
    price: '',
    cost: '',
    priceLocked: false,
    influenceLevel: 3,
    difficultyLevel: 3,
    historicalReads: null,
    historicalPrice: '',
    previouslyCooperated: false
  })
}

function replaceRow(rowKey, blogger) {
  const index = draft.value.rows.findIndex((row) => row.key === rowKey)
  if (index < 0) return
  const oldRow = draft.value.rows[index]
  const history = bloggerHistoryMap.value.get(blogger.name) || {}
  const replacement = rowFromBlogger(blogger, {
    listType: oldRow.listType || 'primary',
    price: oldRow.price || '',
    cost: oldRow.cost || '',
    priceLocked: oldRow.priceLocked,
    recommendation: oldRow.recommendation || '',
    historicalReads: history.averageReads,
    historicalPrice: history.lastPrice,
    previouslyCooperated: previousNames.value.has(blogger.name.toLowerCase())
  })
  draft.value.rows.splice(index, 1, replacement)
  replacingRowKey.value = ''
  pricingSuggestion.value = null
  notify(`已用 ${blogger.name} 替换 ${oldRow.name || '原博主'}，报价与指标已重新计算。`)
}

function toggleListType(row) {
  row.listType = (row.listType || 'primary') === 'backup' ? 'primary' : 'backup'
  pricingSuggestion.value = null
  clearStatus()
}

function removeRow(rowKey) {
  const index = draft.value.rows.findIndex((row) => row.key === rowKey)
  if (index >= 0) draft.value.rows.splice(index, 1)
  selectedKeys.delete(rowKey)
  pricingSuggestion.value = null
}

function removeEmptyRows() {
  draft.value.rows = draft.value.rows.filter((row) => String(row.name || '').trim())
}

function excludePreviousBloggers() {
  if (!previousNames.value.size) {
    notify('当前品牌没有可排除的历史合作博主记录。', true)
    return
  }
  const targets = draft.value.rows.filter((row) => previousNames.value.has(String(row.name || '').trim().toLowerCase()))
  if (!targets.length) {
    notify('当前名单中没有上期已合作博主。')
    return
  }
  if (!window.confirm(`将从本期名单移除 ${targets.length} 位上期已合作博主，是否继续？`)) return
  draft.value.rows = draft.value.rows.filter((row) => !previousNames.value.has(String(row.name || '').trim().toLowerCase()))
  for (const row of targets) selectedKeys.delete(row.key)
  pricingSuggestion.value = null
  notify(`已排除 ${targets.length} 位上期已合作博主。`)
}

function toggleSelected(row, event) {
  if (event.target.checked) selectedKeys.add(row.key)
  else selectedKeys.delete(row.key)
}

function toggleSelectAll() {
  if (selectedKeys.size === draft.value.rows.length && draft.value.rows.length > 0) {
    selectedKeys.clear()
  } else {
    for (const row of draft.value.rows) selectedKeys.add(row.key)
  }
}

function applyBatchPriceAction() {
  try {
    const keys = [...selectedKeys]
    draft.value.rows = applyBatchPrice(draft.value.rows, batchPrice.value, { keys, skipLocked: true })
    pricingSuggestion.value = null
    notify(keys.length ? `已批量设置 ${keys.length} 位选中博主报价。` : '已为全部未锁定正式博主设置报价。')
  } catch (error) {
    notify(error.message, true)
  }
}

function applyBatchCostAction() {
  try {
    const costCents = cents(batchCost.value)
    const keys = selectedKeys.size ? new Set(selectedKeys) : null
    draft.value.rows = draft.value.rows.map((row) => {
      if (keys && !keys.has(row.key)) return row
      if (!keys && (row.listType || 'primary') === 'backup') return row
      return { ...row, cost: formatYuan(costCents) }
    })
    notify(keys ? `已设置 ${keys.size} 位选中博主的采购成本。` : '已为全部正式名单设置采购成本。')
  } catch (error) {
    notify(error.message, true)
  }
}

function applyTierPricingAction() {
  try {
    const priceByTier = {}
    for (const tier of ['A', 'B', 'C', 'D']) {
      if (String(tierPrices[tier] || '').trim() !== '') priceByTier[tier] = tierPrices[tier]
    }
    if (Object.keys(priceByTier).length === 0) {
      notify('请至少填写一个梯队的报价。', true)
      return
    }
    draft.value.rows = applyTierPrices(draft.value.rows, priceByTier, { skipLocked: true })
    pricingSuggestion.value = null
    notify('已按梯队设置未锁定正式博主报价。')
  } catch (error) {
    notify(error.message, true)
  }
}

function generateSuggestion() {
  pricingError.value = ''
  try {
    const options = { rows: draft.value.rows }
    if (pricingMode.value === 'total') options.targetTotal = pricingTarget.value
    else options.targetAverage = pricingTarget.value
    if (!String(pricingTarget.value || '').trim()) throw Error('请填写目标总价或目标均价。')
    pricingSuggestion.value = suggestPrices(draft.value.rows, options)
    if (pricingSuggestion.value) {
      notify(`已生成阶梯报价建议：目标 ${money(pricingSuggestion.value.targetTotalCents)}，建议合计 ${money(pricingSuggestion.value.achievedTotalCents)}。`)
    }
  } catch (error) {
    pricingError.value = error.message
    pricingSuggestion.value = null
  }
}

function applySuggestion() {
  if (!pricingSuggestion.value) return
  draft.value.rows = JSON.parse(JSON.stringify(pricingSuggestion.value.rows))
  notify(`已应用阶梯报价建议，合计 ${money(pricingSuggestion.value.achievedTotalCents)}。可继续手动调整，锁定博主不受批量设置影响。`)
  pricingSuggestion.value = null
}

function generateNegotiationOptions() {
  negotiationError.value = ''
  try {
    const target = String(negotiationTarget.value || draft.value.brandOffer || '').trim()
    if (!target) throw Error('请填写品牌目标总价。')
    negotiationResult.value = buildNegotiationOptions({
      rows: draft.value.rows,
      targetOfferCents: cents(target),
      targetProfitRate: draft.value.targetProfitRate,
      minProfitRate: draft.value.minProfitRate,
      minAcceptableOverrideCents: optionalCents(draft.value.minAcceptableTotal),
      deliveryRequirements: draft.value.deliveryRequirements,
      candidates: candidateRows.value
    })
    notify('已生成压价应对方案；所有方案需你确认后才会写入当前草稿，不会自动修改正式报价。')
  } catch (error) {
    negotiationError.value = error.message
    negotiationResult.value = null
  }
}

function applyNegotiationOption(option) {
  if (!option) return
  const label = option.feasible ? option.label : `${option.label}（仍可能未达目标）`
  if (!window.confirm(`确认将「${label}」写入当前草稿？正式记录在你保存草稿或记录本轮前不会变化。`)) return
  draft.value.rows = JSON.parse(JSON.stringify(option.rows))
  if (option.deliverySuggestion) draft.value.deliveryRequirements = option.deliverySuggestion
  negotiationResult.value = null
  pricingSuggestion.value = null
  notify('调整方案已写入当前草稿，尚未保存；请核对后保存草稿或记录本轮。')
}

async function persistDraftAction() {
  if (working.value) return
  if (locked.value) {
    notify('已成交或已取消的报价不可修改，请先复制方案。', true)
    return
  }
  localBusy.value = true
  try {
    const result = await props.persistDraft(draft.value)
    if (!result?.ok) {
      notify(result?.error || '保存草稿失败。', true)
      return
    }
    savedRecord.value = result.record
    draft.value = JSON.parse(JSON.stringify(result.record))
    notify('草稿已加密保存并同步到站长设备。')
  } finally {
    localBusy.value = false
  }
}

async function persistRoundAction() {
  if (working.value) return
  if (locked.value) {
    notify('已成交或已取消的报价不可继续议价，请先复制方案。', true)
    return
  }
  if (!String(draft.value.brand || '').trim()) {
    notify('请先填写品牌名称。', true)
    return
  }
  if (!metrics.value.ok) {
    notify(metrics.value.error || '报价数据无效，请先完善名单与金额。', true)
    return
  }
  const actionId = roundAction.value
  if (actionId === 'confirm_deal') {
    const dealCents = optionalCents(draft.value.dealTotal)
    if (!dealCents) {
      notify('请填写最终成交总额。', true)
      return
    }
    const below = optionalCents(draft.value.minAcceptableTotal) != null
      ? dealCents < optionalCents(draft.value.minAcceptableTotal)
      : metrics.value.minAcceptableTotal != null && dealCents < metrics.value.minAcceptableTotal
    const warning = below ? '注意：该成交价低于最低可接受成交价，利润将低于底线。\n' : ''
    if (!window.confirm(`${warning}确认按 ${money(dealCents)} 确认成交并锁定记录？`)) return
  }
  if (actionId === 'counter_offer' && !optionalCents(draft.value.brandOffer)) {
    notify('记录品牌还价前请填写品牌还价总额。', true)
    return
  }
  localBusy.value = true
  try {
    const result = await props.persistRound(draft.value, actionId, {
      note: roundNote.value,
      brandOfferTotal: draft.value.brandOffer,
      dealTotal: actionId === 'confirm_deal' ? draft.value.dealTotal : undefined
    })
    if (!result?.ok) {
      notify(result?.error || '记录本轮失败。', true)
      return
    }
    savedRecord.value = result.record
    draft.value = JSON.parse(JSON.stringify(result.record))
    roundNote.value = ''
    negotiationResult.value = null
    pricingSuggestion.value = null
    if (!['won', 'cancelled', 'expired'].includes(savedRecord.value.status)) {
      roundAction.value = 'revise_quote'
    }
    notify(`已记录「${ROUND_ACTIONS.find((item) => item.id === actionId)?.label || actionId}」并生成独立历史快照。`)
  } finally {
    localBusy.value = false
  }
}

async function markExpiredAction() {
  if (working.value || locked.value || statusCode.value === 'expired') return
  localBusy.value = true
  try {
    const result = await props.persistRound(draft.value, 'expire', {})
    if (!result?.ok) {
      notify(result?.error || '标记过期失败。', true)
      return
    }
    savedRecord.value = result.record
    draft.value = JSON.parse(JSON.stringify(result.record))
    notify('已标记为已过期。')
  } finally {
    localBusy.value = false
  }
}

function duplicateAction() {
  emit('duplicate', draft.value)
}

function openPreview(version) {
  try {
    const html = buildQuoteDocumentHtml(draft.value, version, null)
    preview.value = {
      version,
      title: version === 'internal' ? '联盟内部版预览（严禁外发）' : '品牌方版本预览',
      html
    }
  } catch (error) {
    notify(error.message, true)
  }
}

function printPreview() {
  if (!preview.value) return
  const printWindow = window.open('', '_blank', 'width=1100,height=760')
  if (!printWindow) {
    notify('无法打开 PDF 导出窗口，请允许浏览器弹窗后重试。', true)
    return
  }
  printWindow.document.open()
  printWindow.document.write(preview.value.html)
  printWindow.document.close()
  printWindow.focus()
  printWindow.setTimeout(() => printWindow.print(), 250)
}

function exportPdf(version) {
  try {
    const html = buildQuoteDocumentHtml(draft.value, version, null)
    const printWindow = window.open('', '_blank', 'width=1100,height=760')
    if (!printWindow) {
      notify('无法打开 PDF 导出窗口，请允许浏览器弹窗后重试。', true)
      return
    }
    printWindow.document.open()
    printWindow.document.write(html)
    printWindow.document.close()
    printWindow.focus()
    printWindow.setTimeout(() => printWindow.print(), 250)
    notify(`已打开${version === 'internal' ? '内部版' : '品牌方版'} PDF 打印窗口。`)
  } catch (error) {
    notify(error.message, true)
  }
}

function exportExcel(version) {
  try {
    const html = buildQuoteExcelHtml(draft.value, version, null)
    const blob = new Blob([`\ufeff${html}`], { type: 'application/vnd.ms-excel;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = quoteExportFileName(draft.value, version, 'xls')
    link.click()
    URL.revokeObjectURL(url)
    notify(`已导出${version === 'internal' ? '内部版' : '品牌方版'} Excel。`)
  } catch (error) {
    notify(error.message, true)
  }
}

async function copyWechat() {
  try {
    const text = buildWechatMessage(draft.value, null)
    await navigator.clipboard.writeText(text)
    notify('已复制品牌方商务沟通话术（不含内部成本、利润、还价与备注）。')
  } catch (error) {
    notify(`复制失败：${error.message || '请检查剪贴板权限。'}`, true)
  }
}

async function copyLedgerDraft() {
  try {
    const text = JSON.stringify(buildLedgerDraft(draft.value, null), null, 2)
    await navigator.clipboard.writeText(text)
    notify('已复制台账公开字段草稿（不含任何金额，settlement 为 null）。正式台账仍需按 data/ledger 规范提交。')
  } catch (error) {
    notify(`复制失败：${error.message || '请检查剪贴板权限。'}`, true)
  }
}

function closePreview() {
  preview.value = null
}
</script>

<template>
  <section class="space-y-4 text-sm text-slate-800">
    <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
      <div class="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div class="min-w-0">
          <button type="button" class="text-xs font-semibold text-indigo-700 hover:text-indigo-900" @click="emit('back')">← 返回报价管理</button>
          <div class="mt-2 flex flex-wrap items-center gap-2">
            <h2 class="truncate text-xl font-bold text-slate-900">
              {{ draft.brand || '新建报价方案' }}<span v-if="draft.batch" class="text-base font-normal text-slate-500"> · {{ draft.batch }}</span>
            </h2>
            <span class="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{{ statusLabel }}</span>
            <span v-if="statusCode === 'expired'" class="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">已过有效期</span>
          </div>
          <p class="mt-1 text-xs text-slate-500">仅站长可见 · 所有商务金额与内部备注在浏览器加密后同步；保存后跨设备需已登记设备公钥授权。</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn" :disabled="working" @click="duplicateAction">复制为新一期</button>
          <button v-if="!locked && statusCode !== 'expired'" type="button" class="btn" :disabled="working" @click="markExpiredAction">标记已过期</button>
          <button type="button" class="btn btn-primary" :disabled="working || locked" @click="persistDraftAction">
            {{ working ? '保存中…' : '保存草稿' }}
          </button>
        </div>
      </div>
      <p v-if="locked" class="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-6 text-amber-900">
        当前报价已{{ statusLabel }}并锁定。如需再次合作，请点击「复制为新一期」。
      </p>
      <p v-if="message" class="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs leading-6 text-emerald-800" role="status">{{ message }}</p>
      <p v-if="errorMessage" class="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs leading-6 text-rose-800" role="alert">{{ errorMessage }}</p>

      <div v-if="draft.brand && brandHistory.summary.dealCount + brandHistory.summary.quoteCount > 0" class="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 text-xs leading-6 text-slate-600">
        <p class="font-semibold text-indigo-900">品牌历史合作</p>
        <p class="mt-1">
          历史报价 {{ brandHistory.summary.quoteCount }} 份 · 历史成交 {{ brandHistory.summary.wonCount }} 份 ·
          台账合作 {{ brandHistory.summary.dealCount }} 条 · 关联报告 {{ brandHistory.summary.reportCount }} 份 ·
          历史阅读 {{ brandHistory.summary.totalReads.toLocaleString('zh-CN') }}
        </p>
        <p v-if="brandHistory.previousBloggers.length" class="mt-1">
          上期已合作博主：{{ brandHistory.previousBloggers.join('、') }}
          <button type="button" class="ml-2 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 font-semibold text-amber-800 hover:bg-amber-100" @click="excludePreviousBloggers">
            一键排除上期已合作人员
          </button>
        </p>
      </div>
    </div>

    <div class="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)_330px]">
      <!-- 博主选择 -->
      <aside class="order-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm xl:order-1 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
        <div class="flex items-start justify-between gap-2">
          <div>
            <h3 class="text-base font-bold text-slate-900">博主花名册</h3>
            <p class="mt-1 text-xs text-slate-500">复用现有花名册，按粉丝、平台、技术方向筛选。</p>
          </div>
          <span class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">{{ filteredBloggers.length }}</span>
        </div>
        <div v-if="replacingRowKey" class="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
          替换模式：点击下方博主的「替换」按钮。
          <button type="button" class="ml-1 font-semibold underline" @click="replacingRowKey = ''">取消</button>
        </div>
        <label class="field mt-3">
          搜索
          <input v-model="rosterSearch" type="search" placeholder="昵称 / 简介 / 技术方向">
        </label>
        <div class="mt-3 grid grid-cols-2 gap-2">
          <label class="field">
            平台
            <select v-model="rosterPlatform">
              <option value="all">全部平台</option>
              <option v-for="platform in platformOptions" :key="platform" :value="platform">{{ platform }}</option>
            </select>
          </label>
          <label class="field">
            粉丝量
            <select v-model="rosterFollowers">
              <option value="all">不限</option>
              <option value="0-5">5K 以下</option>
              <option value="5-10">5K - 10K</option>
              <option value="10-30">10K - 30K</option>
              <option value="30+">30K 以上</option>
            </select>
          </label>
        </div>
        <label class="field mt-2">
          技术方向
          <select v-model="rosterSpecialty">
            <option value="all">全部方向</option>
            <option v-for="item in specialtyOptions" :key="item" :value="item">{{ item }}</option>
          </select>
        </label>

        <div class="mt-3 space-y-2">
          <article v-for="blogger in filteredBloggers" :key="blogger.id" class="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="truncate font-semibold text-slate-900">{{ blogger.name }}</p>
                <p class="mt-0.5 text-[11px] text-slate-500">{{ blogger.followers }} · {{ blogger.primaryPlatform || '多平台' }}</p>
              </div>
              <span v-if="previousNames.has(blogger.name.toLowerCase())" class="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">曾合作</span>
            </div>
            <p class="mt-1 line-clamp-2 text-[11px] leading-5 text-slate-600">{{ blogger.introduction }}</p>
            <p v-if="blogger.specialties.length" class="mt-1 line-clamp-1 text-[11px] text-indigo-700">{{ blogger.specialties.join(' / ') }}</p>
            <p v-if="blogger.history.cooperationCount" class="mt-1 text-[10px] text-slate-500">
              历史报告 {{ blogger.history.cooperationCount }} 次<span v-if="blogger.history.averageReads"> · 平均阅读 {{ blogger.history.averageReads.toLocaleString('zh-CN') }}</span>
            </p>
            <div class="mt-2 flex flex-wrap gap-1.5">
              <template v-if="replacingRowKey">
                <button type="button" class="rounded-md bg-amber-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-700" @click="addBlogger(blogger)">替换</button>
              </template>
              <template v-else>
                <button v-if="!existingNames.has(blogger.name.toLowerCase())" type="button" class="rounded-md bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700" @click="addBlogger(blogger, 'primary')">加入正式</button>
                <button v-if="!existingNames.has(blogger.name.toLowerCase())" type="button" class="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50" @click="addBlogger(blogger, 'backup')">备选</button>
                <span v-if="existingNames.has(blogger.name.toLowerCase())" class="rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700">已加入</span>
              </template>
            </div>
          </article>
          <p v-if="filteredBloggers.length === 0" class="rounded-lg bg-slate-50 p-3 text-center text-xs text-slate-500">没有匹配的博主。</p>
        </div>
        <div class="mt-3 flex flex-wrap gap-2">
          <button type="button" class="btn" @click="addCustomRow('primary')">＋ 手动添加正式博主</button>
          <button type="button" class="btn" @click="addCustomRow('backup')">＋ 手动添加备选</button>
        </div>
      </aside>

      <!-- 中间报价明细 -->
      <div class="order-3 min-w-0 space-y-4 xl:order-2">
        <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
          <h3 class="text-base font-bold text-slate-900">基本信息</h3>
          <div class="mt-3 grid gap-3 sm:grid-cols-2">
            <label class="field">
              品牌名称 *
              <input v-model="draft.brand" :disabled="locked" placeholder="品牌 / 项目">
            </label>
            <label class="field">
              推广产品
              <input v-model="draft.product" :disabled="locked" placeholder="产品 / 活动名称">
            </label>
            <label class="field">
              合作批次
              <input v-model="draft.batch" :disabled="locked" placeholder="如 1 期 / 春季推广">
            </label>
            <label class="field">
              预期人数
              <input v-model="draft.expectedCount" :disabled="locked" inputmode="numeric" placeholder="计划合作博主人数">
            </label>
            <label class="field sm:col-span-2">
              推广需求
              <textarea v-model="draft.requirements" :disabled="locked" rows="2" placeholder="推广目标、受众、重点卖点等" />
            </label>
            <label class="field">
              预算范围下限（元）
              <input v-model="draft.budgetMin" :disabled="locked" inputmode="decimal" placeholder="可选">
            </label>
            <label class="field">
              预算范围上限（元）
              <input v-model="draft.budgetMax" :disabled="locked" inputmode="decimal" placeholder="可选">
            </label>
            <label class="field">
              合作平台（顿号或逗号分隔）
              <input :value="(draft.platforms || []).join('、')" :disabled="locked" placeholder="掘金、CSDN、公众号" @input="updateListField('platforms', $event)">
            </label>
            <label class="field">
              内容形式（顿号或逗号分隔）
              <input :value="(draft.contentFormats || []).join('、')" :disabled="locked" placeholder="原创图文、视频、社群" @input="updateListField('contentFormats', $event)">
            </label>
            <label class="field sm:col-span-2">
              交付要求
              <textarea v-model="draft.deliveryRequirements" :disabled="locked" rows="2" />
            </label>
            <div class="sm:col-span-2 flex flex-wrap gap-2">
              <span class="text-xs text-slate-500">常用平台：</span>
              <button v-for="platform in PLATFORM_OPTIONS.slice(0, 7)" :key="platform" type="button" class="rounded-full border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-50" :disabled="locked" @click="draft.platforms = [...new Set([...(draft.platforms || []), platform])]">{{ platform }}</button>
            </div>
            <label class="field">
              目标平均报价（元）
              <input v-model="draft.targetAverage" :disabled="locked" inputmode="decimal" placeholder="用于阶梯建议参考">
            </label>
            <label class="field">
              目标利润率（%）
              <input v-model="draft.targetProfitRate" :disabled="locked" inputmode="decimal" placeholder="如 30">
            </label>
            <label class="field">
              最低利润率（%）
              <input v-model="draft.minProfitRate" :disabled="locked" inputmode="decimal" placeholder="如 15">
            </label>
            <label class="field">
              最低可接受成交价覆盖（元，可选）
              <input v-model="draft.minAcceptableTotal" :disabled="locked" inputmode="decimal" placeholder="留空则按最低利润率计算">
            </label>
            <label class="field">
              预计发布时间
              <input v-model="draft.publishDate" :disabled="locked" type="date">
            </label>
            <label class="field">
              报价有效期至
              <input v-model="draft.validUntil" :disabled="locked" type="date">
            </label>
            <label class="field sm:col-span-2">
              内部备注（仅站长可见）
              <textarea v-model="draft.internalNotes" :disabled="locked" rows="2" placeholder="仅内部版导出展示，严禁外发" />
            </label>
            <label class="field">
              关联正式台账编码
              <input v-model="draft.linkedDealId" :disabled="locked" placeholder="如 finclip-cpc-2（成交后人工登记台账）">
            </label>
          </div>
        </section>

        <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-base font-bold text-slate-900">名单与阶梯报价</h3>
              <p class="mt-1 text-xs text-slate-500">正式名单计入报价总额，备选名单不参与计算；支持逐人、批量、按梯队与智能建议。</p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="btn" @click="toggleSelectAll">{{ selectedKeys.size === draft.rows.length && draft.rows.length ? '取消全选' : '全选' }}</button>
              <button type="button" class="btn" @click="removeEmptyRows">清理空行</button>
            </div>
          </div>

          <div class="mt-3 grid gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 sm:grid-cols-2">
            <div class="flex flex-wrap items-end gap-2">
              <label class="field flex-1">
                批量设置报价（元）
                <input v-model="batchPrice" :disabled="locked" inputmode="decimal" placeholder="应用到选中/全部未锁定正式博主">
              </label>
              <button type="button" class="btn" :disabled="locked" @click="applyBatchPriceAction">应用</button>
            </div>
            <div class="flex flex-wrap items-end gap-2">
              <label class="field flex-1">
                批量设置采购成本（元）
                <input v-model="batchCost" :disabled="locked" inputmode="decimal" placeholder="应用到选中/全部正式博主">
              </label>
              <button type="button" class="btn" :disabled="locked" @click="applyBatchCostAction">应用</button>
            </div>
            <div class="sm:col-span-2">
              <p class="text-xs font-medium text-slate-600">按梯队设置报价（元）</p>
              <div class="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-5">
                <label v-for="tier in ['A','B','C','D']" :key="tier" class="field">
                  {{ tier }} 档
                  <input v-model="tierPrices[tier]" :disabled="locked" inputmode="decimal" placeholder="单价">
                </label>
                <button type="button" class="btn self-end" :disabled="locked" @click="applyTierPricingAction">应用梯队价</button>
              </div>
            </div>
            <div class="sm:col-span-2 border-t border-slate-200 pt-3">
              <p class="text-xs font-medium text-slate-600">阶梯报价建议（透明规则：粉丝梯队 × 多平台/影响力/难度/历史阅读/历史价格系数）</p>
              <div class="mt-1 flex flex-wrap items-end gap-2">
                <label class="field">
                  目标类型
                  <select v-model="pricingMode" :disabled="locked">
                    <option value="average">目标均价</option>
                    <option value="total">目标总价</option>
                  </select>
                </label>
                <label class="field flex-1">
                  {{ pricingMode === 'total' ? '目标总价（元）' : '目标均价（元）' }}
                  <input v-model="pricingTarget" :disabled="locked" inputmode="decimal" placeholder="输入后自动生成阶梯报价建议">
                </label>
                <button type="button" class="btn" :disabled="locked" @click="generateSuggestion">生成建议</button>
              </div>
              <p v-if="pricingError" class="mt-2 text-xs text-rose-700">{{ pricingError }}</p>
              <div v-if="pricingSuggestion" class="mt-2 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <p class="text-xs font-semibold text-indigo-900">
                    建议合计 {{ money(pricingSuggestion.achievedTotalCents) }} · 目标 {{ money(pricingSuggestion.targetTotalCents) }} · 均价 {{ money(pricingSuggestion.targetAverageCents) }}
                  </p>
                  <div class="flex gap-2">
                    <button type="button" class="btn btn-primary" :disabled="locked" @click="applySuggestion">应用到报价</button>
                    <button type="button" class="btn" @click="pricingSuggestion = null">取消</button>
                  </div>
                </div>
                <ul class="mt-2 space-y-1 text-[11px] leading-5 text-slate-600">
                  <li v-for="item in pricingSuggestion.explanations" :key="item.key">
                    <span class="font-semibold text-slate-800">{{ item.name }}</span>：{{ money(item.priceCents) }} · {{ item.reason }}
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div v-if="draft.rows.length === 0" class="mt-4 rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">
            从左侧花名册选择博主加入正式或备选名单。
          </div>

          <div class="mt-4 space-y-3">
            <article v-for="row in draft.rows" :key="row.key" class="rounded-xl border border-slate-200 p-3" :class="(row.listType || 'primary') === 'backup' ? 'bg-amber-50/40' : 'bg-white'">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="flex min-w-0 items-start gap-2">
                  <input type="checkbox" class="mt-1" :checked="selectedKeys.has(row.key)" @change="toggleSelected(row, $event)">
                  <div class="min-w-0">
                    <p class="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900">
                      {{ row.name || '未命名博主' }}
                      <span v-if="previousNames.has(String(row.name || '').toLowerCase())" class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">该品牌曾合作</span>
                      <span class="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">{{ row.followers || '—' }}</span>
                      <span class="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] text-indigo-700">{{ row.primaryPlatform || '多平台' }}</span>
                    </p>
                    <p class="mt-0.5 line-clamp-1 text-[11px] text-slate-500">{{ (row.specialties || []).join(' / ') }}</p>
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <select v-model="row.listType" class="rounded-md border border-slate-200 px-1.5 py-1 text-[11px]" :disabled="locked" aria-label="名单类型">
                    <option value="primary">正式</option>
                    <option value="backup">备选</option>
                  </select>
                  <button type="button" class="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50" :disabled="locked" @click="replacingRowKey = row.key">替换</button>
                  <button type="button" class="rounded-md border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50" :disabled="locked" @click="removeRow(row.key)">移除</button>
                </div>
              </div>
              <div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label class="field">
                  梯队
                  <select v-model="row.tier" :disabled="locked">
                    <option v-for="tier in PRICING_CONFIG.tiers" :key="tier.id" :value="tier.id">{{ tier.id }} · {{ tier.label }}</option>
                  </select>
                </label>
                <label class="field">
                  对外报价（元）
                  <input v-model="row.price" :disabled="locked" inputmode="decimal" placeholder="单人报价">
                </label>
                <label class="field">
                  采购成本（元）
                  <input v-model="row.cost" :disabled="locked" inputmode="decimal" placeholder="待定">
                </label>
                <label class="flex items-center gap-2 pt-5 text-xs text-slate-600">
                  <input v-model="row.priceLocked" type="checkbox" :disabled="locked">
                  锁定报价
                </label>
              </div>
              <details class="mt-2 text-[11px] text-slate-600">
                <summary class="cursor-pointer font-medium text-indigo-700">个人优势、推荐理由与报价因子</summary>
                <div class="mt-2 grid gap-2 sm:grid-cols-2">
                  <label class="field sm:col-span-2">
                    优势及推荐理由
                    <textarea v-model="row.recommendation" rows="2" :disabled="locked" :placeholder="(row.advantages || []).join('；') || '填写推荐理由'" />
                  </label>
                  <label class="field sm:col-span-2">
                    建议创作方向
                    <input v-model="row.suggestedDirection" :disabled="locked" placeholder="如：前端工程化实践 / AI 工具测评">
                  </label>
                  <label class="field">
                    技术影响力（1-5）
                    <select v-model.number="row.influenceLevel" :disabled="locked">
                      <option v-for="n in 5" :key="n" :value="n">{{ n }}</option>
                    </select>
                  </label>
                  <label class="field">
                    创作难度（1-5）
                    <select v-model.number="row.difficultyLevel" :disabled="locked">
                      <option v-for="n in 5" :key="n" :value="n">{{ n }}</option>
                    </select>
                  </label>
                  <label class="field">
                    历史文章平均阅读
                    <input v-model="row.historicalReads" :disabled="locked" inputmode="numeric" placeholder="可选">
                  </label>
                  <label class="field">
                    历史报价/成交价（元）
                    <input v-model="row.historicalPrice" :disabled="locked" inputmode="decimal" placeholder="可选">
                  </label>
                  <p v-if="row.introduction" class="sm:col-span-2 leading-5 text-slate-500">简介：{{ row.introduction }}</p>
                </div>
              </details>
            </article>
          </div>
          <p v-if="backupRows.length" class="mt-3 text-xs text-slate-500">当前备选名单 {{ backupRows.length }} 位，不计入报价总额与利润测算，可在内部版中导出。</p>
        </section>

        <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
          <h3 class="text-base font-bold text-slate-900">压价应对辅助</h3>
          <p class="mt-1 text-xs text-slate-500">根据品牌目标总价生成可解释调整方案；所有调整需你确认后写入当前草稿，不会自动修改正式报价。</p>
          <div class="mt-3 flex flex-wrap items-end gap-2">
            <label class="field flex-1">
              品牌目标总价（元）
              <input v-model="negotiationTarget" inputmode="decimal" placeholder="默认取品牌还价总额">
            </label>
            <button type="button" class="btn" @click="generateNegotiationOptions">生成调整方案</button>
          </div>
          <p v-if="negotiationError" class="mt-2 text-xs text-rose-700">{{ negotiationError }}</p>
          <div v-if="negotiationResult" class="mt-3 space-y-2">
            <p class="text-xs text-slate-500">
              当前报价 {{ money(negotiationResult.currentMetrics.total) }} → 目标 {{ money(negotiationResult.targetOfferCents) }}
            </p>
            <article v-for="option in negotiationResult.options" :key="option.kind" class="rounded-xl border border-slate-200 p-3">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p class="font-semibold text-slate-900">{{ option.label }}</p>
                  <p class="mt-1 text-xs leading-5 text-slate-600">{{ option.description }}</p>
                  <p v-if="option.metrics" class="mt-1 text-xs text-slate-700">
                    方案合计 {{ money(option.metrics.total) }} · 成本 {{ money(option.metrics.cost) }} ·
                    毛利 {{ money(option.metrics.grossProfit) }} · 毛利率 {{ formatPercent(option.metrics.marginRate) }}
                  </p>
                  <p v-if="option.warnings.length" class="mt-1 text-xs font-semibold text-rose-700">{{ option.warnings.join('；') }}</p>
                </div>
                <button type="button" class="btn" :disabled="locked" @click="applyNegotiationOption(option)">采用为草稿</button>
              </div>
            </article>
          </div>
        </section>

        <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
          <h3 class="text-base font-bold text-slate-900">报价单导出与商务话术</h3>
          <p class="mt-1 text-xs text-slate-500">对外版本严格排除采购成本、利润、最低报价、还价历史、备选名单及内部备注。</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <button type="button" class="btn" @click="openPreview('brand')">预览品牌方版本</button>
            <button type="button" class="btn" @click="openPreview('internal')">预览联盟内部版</button>
            <button type="button" class="btn" @click="exportExcel('brand')">导出品牌版 Excel</button>
            <button type="button" class="btn" @click="exportExcel('internal')">导出内部版 Excel</button>
            <button type="button" class="btn" @click="exportPdf('brand')">导出品牌版 PDF</button>
            <button type="button" class="btn" @click="exportPdf('internal')">导出内部版 PDF</button>
            <button type="button" class="btn btn-primary" @click="copyWechat">复制微信商务话术</button>
            <button type="button" class="btn" @click="copyLedgerDraft">复制台账公开字段草稿</button>
          </div>
          <p class="mt-2 text-[11px] leading-5 text-slate-500">正式合作台账仍以 Git 的 data/ledger 为唯一权威源；成交后请复制公开字段草稿、补全编码并执行 ledger:validate 与 ledger:sync，不在网页直接修改台账。</p>
        </section>

        <QuoteRoundHistory :record="draft" />
      </div>

      <!-- 右侧实时利润与议价 -->
      <aside class="order-1 space-y-4 xl:order-3 xl:sticky xl:top-20 xl:self-start">
        <section class="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-sky-50 p-4 shadow-sm">
          <h3 class="text-base font-bold text-slate-900">实时利润测算</h3>
          <template v-if="metrics.ok">
            <div class="mt-3 grid grid-cols-2 gap-2">
              <div class="rounded-lg bg-white/80 p-3">
                <p class="text-[11px] text-slate-500">报价总额</p>
                <p class="mt-1 text-lg font-bold text-slate-900 tabular-nums">{{ money(metrics.total) }}</p>
              </div>
              <div class="rounded-lg bg-white/80 p-3">
                <p class="text-[11px] text-slate-500">平均报价</p>
                <p class="mt-1 text-lg font-bold text-slate-900 tabular-nums">{{ money(metrics.average) }}</p>
              </div>
              <div class="rounded-lg bg-white/80 p-3">
                <p class="text-[11px] text-slate-500">采购总成本</p>
                <p class="mt-1 text-lg font-bold text-slate-900 tabular-nums">{{ metrics.costKnown ? money(metrics.cost) : '成本待补齐' }}</p>
              </div>
              <div class="rounded-lg bg-white/80 p-3">
                <p class="text-[11px] text-slate-500">预计毛利 / 毛利率</p>
                <p class="mt-1 text-lg font-bold text-emerald-700 tabular-nums">{{ money(metrics.grossProfit) }} · {{ formatPercent(metrics.marginRate) }}</p>
              </div>
              <div class="rounded-lg bg-white/80 p-3">
                <p class="text-[11px] text-slate-500">最低可接受成交价</p>
                <p class="mt-1 text-base font-bold text-slate-900 tabular-nums">{{ money(metrics.minAcceptableTotal) }}</p>
              </div>
              <div class="rounded-lg bg-white/80 p-3">
                <p class="text-[11px] text-slate-500">当前剩余议价空间</p>
                <p class="mt-1 text-base font-bold text-slate-900 tabular-nums">{{ money(metrics.remainingRoom) }}</p>
              </div>
            </div>
            <div v-if="metrics.belowFloor" class="mt-3 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-semibold leading-5 text-rose-800">
              🚨 当前利润率 {{ formatPercent(metrics.marginRate) }} 低于最低利润率底线 {{ formatPercent(metrics.minProfitRate) }}。
            </div>
            <p v-else-if="metrics.belowTarget" class="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold leading-5 text-amber-800">
              当前利润率 {{ formatPercent(metrics.marginRate) }} 低于目标利润率 {{ formatPercent(metrics.targetProfitRate) }}。
            </p>
            <div class="mt-3 rounded-xl border border-slate-200 bg-white/80 p-3">
              <label class="field">
                品牌还价总额（元）
                <input v-model="draft.brandOffer" :disabled="locked" inputmode="decimal" placeholder="填写后测算品牌还价后利润">
              </label>
              <p v-if="metrics.brandOfferTotal" class="mt-2 text-xs leading-5 text-slate-600">
                还价后毛利 {{ money(metrics.offerProfit) }} · 毛利率 {{ formatPercent(metrics.offerMarginRate) }} ·
                议价空间 {{ money(metrics.offerRemainingRoom) }}
              </p>
              <p v-if="metrics.offerBelowFloor" class="mt-2 rounded-lg bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700">
                品牌还价低于最低可接受成交价，不建议直接接受。
              </p>
              <p v-else-if="metrics.offerBelowTarget" class="mt-2 rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">
                品牌还价低于目标利润率。
              </p>
            </div>
          </template>
          <p v-else class="mt-3 rounded-xl bg-white/80 p-3 text-xs leading-5 text-slate-600">
            {{ metrics.error }}
          </p>
        </section>

        <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 class="text-base font-bold text-slate-900">记录议价轮次</h3>
          <p class="mt-1 text-xs text-slate-500">每次操作都会保存完整独立快照，成交后自动锁定。</p>
          <fieldset :disabled="locked || working" class="mt-3 space-y-2">
            <label class="field">
              本轮动作
              <select v-model="roundAction">
                <option v-for="action in negotiationActions" :key="action.id" :value="action.id">{{ action.label }}</option>
              </select>
            </label>
            <label v-if="roundAction === 'confirm_deal'" class="field">
              最终成交总额（元）
              <input v-model="draft.dealTotal" inputmode="decimal" placeholder="最终与品牌确认的总价">
            </label>
            <label class="field">
              沟通备注（内部）
              <textarea v-model="roundNote" rows="2" placeholder="例如缩减平台、增加篇数、更换博主或排期调整" />
            </label>
            <button type="button" class="btn btn-primary w-full" :disabled="locked || working" @click="persistRoundAction">
              {{ working ? '处理中…' : '记录本轮并保存' }}
            </button>
          </fieldset>
        </section>
      </aside>
    </div>

    <div v-if="preview" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" @click.self="closePreview">
      <div class="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div class="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <h3 class="font-bold text-slate-900">{{ preview.title }}</h3>
          <div class="flex gap-2">
            <button type="button" class="btn btn-primary" @click="printPreview">打印 / 存为 PDF</button>
            <button type="button" class="btn" @click="closePreview">关闭</button>
          </div>
        </div>
        <div class="min-h-0 flex-1 overflow-auto bg-slate-100 p-3">
          <iframe :title="preview.title" :srcdoc="preview.html" class="h-[70vh] w-full rounded-lg border border-slate-200 bg-white" />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.btn { @apply inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50; }
.btn-primary { @apply border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700; }
.field { @apply block text-xs font-medium text-slate-600; }
.field :is(input:not([type='checkbox']), select, textarea) { @apply mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-normal text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50 disabled:text-slate-500; }
</style>
