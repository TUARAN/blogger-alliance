<script setup>
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useAuth } from '../composables/useAuth.js'
import QuoteEditor from './QuoteEditor.vue'
import QuoteRoundHistory from './QuoteRoundHistory.vue'
import {
  buildBrandHistory,
  cents,
  createEmptyQuote,
  duplicateQuote,
  effectiveStatus,
  formatPercent,
  money,
  normalizeBrand,
  recordRound,
  safeMetrics,
  saveDraft,
  statusText
} from '../utils/quotes.js'
import {
  deleteQuoteRecord,
  explainInternalDataError,
  fetchCommercialDeals,
  fetchPromotionReports,
  fetchQuoteRecords,
  saveQuoteRecord
} from '../utils/internalDataApi.js'
import {
  decryptQuoteList,
  refreshQuoteCipherRecipients,
  sealQuoteRecordPayload
} from '../utils/quoteStorage.js'
import { getActiveLedgerDevices, isDeviceRegistered } from '../utils/ledgerDevices.js'

const props = defineProps({
  device: { type: Object, required: true }
})

const { getAccessToken } = useAuth()

const records = ref([])
const unauthorized = ref([])
const deals = ref([])
const reports = ref([])
const loading = ref(true)
const busy = ref(false)
const loadError = ref('')
const message = ref('')
const view = ref('list')
const statusFilter = ref('all')
const keyword = ref('')
const editingRecord = shallowRef(null)
const editorKey = ref(0)
const selectedRoundsId = ref('')
const selectedHistoryKey = ref('')

const TABS = [
  { id: 'list', label: '报价管理' },
  { id: 'new', label: '新建报价' },
  { id: 'rounds', label: '议价记录' },
  { id: 'won', label: '历史成交' },
  { id: 'history', label: '客户合作历史' }
]

const STATUS_BADGE = {
  draft: 'bg-slate-100 text-slate-700',
  quoted: 'bg-indigo-50 text-indigo-700',
  negotiating: 'bg-amber-50 text-amber-800',
  won: 'bg-emerald-50 text-emerald-700',
  cancelled: 'bg-rose-50 text-rose-700',
  expired: 'bg-slate-200 text-slate-600'
}

const STATUS_OPTIONS = [
  { value: 'all', label: '全部状态' },
  { value: 'draft', label: '草稿' },
  { value: 'quoted', label: '已报价' },
  { value: 'negotiating', label: '议价中' },
  { value: 'won', label: '已成交' },
  { value: 'cancelled', label: '已取消' },
  { value: 'expired', label: '已过期' }
]

const registeredDevice = computed(() => isDeviceRegistered(props.device?.kid))
const activeDeviceCount = computed(() => getActiveLedgerDevices().length)

function stripMeta(record) {
  const clone = JSON.parse(JSON.stringify(record || {}))
  const { _revision, _updatedAt, _cipher, ...payload } = clone
  return payload
}

function timestamp(record) {
  return record?._updatedAt || record?.updatedAt || record?.createdAt || ''
}

function sortRecords(list) {
  return [...list].sort((a, b) => {
    const left = timestamp(a)
    const right = timestamp(b)
    if (left !== right) return right.localeCompare(left)
    return String(a.id).localeCompare(String(b.id))
  })
}

function updateRecords(next) {
  records.value = sortRecords([next, ...records.value.filter((item) => item.id !== next.id)])
}

function setMessage(text) {
  message.value = text
  loadError.value = ''
}

function friendlyError(error, context = 'admin') {
  const code = error?.message || ''
  if (code === 'QUOTE_CONFLICT') return '该报价已在其他窗口或设备更新，请刷新后重试。'
  if (code === 'INVALID_QUOTE_ENVELOPE') return '报价密文格式无效，已拒绝写入。'
  if (code === 'INVALID_QUOTE_STATUS' || code === 'INVALID_QUOTE_ID') return '报价元数据无效，请刷新后重试。'
  if (code === 'SUPABASE_DATA_REQUEST_FAILED') return '报价表可能尚未初始化，请先执行 npm run supabase:migrate（010_quote_records.sql）。'
  return explainInternalDataError(error, context)
}

async function loadAll() {
  loading.value = true
  loadError.value = ''
  try {
    const token = await getAccessToken()
    if (!token) throw new Error('UNAUTHORIZED')
    const [quoteRows, dealRows, reportRows] = await Promise.all([
      fetchQuoteRecords(token),
      fetchCommercialDeals(token).catch(() => []),
      fetchPromotionReports(token).catch(() => [])
    ])
    deals.value = Array.isArray(dealRows) ? dealRows : []
    reports.value = Array.isArray(reportRows) ? reportRows : []
    const { records: decrypted, unauthorized: unauthorizedRows } = await decryptQuoteList(quoteRows, props.device)
    records.value = sortRecords(decrypted)
    unauthorized.value = unauthorizedRows
  } catch (error) {
    loadError.value = friendlyError(error, 'read')
    records.value = []
    unauthorized.value = []
  } finally {
    loading.value = false
  }
}

async function refreshAll() {
  if (busy.value) return
  busy.value = true
  try {
    await loadAll()
    setMessage('已刷新最新报价与历史合作数据。')
  } finally {
    busy.value = false
  }
}

async function upsertQuoteRecord(record) {
  const token = await getAccessToken()
  if (!token) throw new Error('UNAUTHORIZED')
  const existingRevision = Number(record?._revision || 0)
  const payload = stripMeta(record)
  const cipher = await sealQuoteRecordPayload(payload, props.device)
  const saved = await saveQuoteRecord(token, payload.id, {
    status: payload.status || 'draft',
    cipher,
    expectedRevision: existingRevision
  })
  const next = {
    ...payload,
    status: saved?.status || payload.status || 'draft',
    _revision: Number(saved?.revision || existingRevision + 1),
    _updatedAt: saved?.updatedAt || new Date().toISOString(),
    _cipher: saved?.cipher || cipher
  }
  updateRecords(next)
  return next
}

function ensureBase(draftRecord) {
  const existing = records.value.find((item) => item.id === draftRecord.id)
  if (existing) return JSON.parse(JSON.stringify(existing))
  const empty = createEmptyQuote()
  return {
    ...empty,
    id: draftRecord.id || empty.id,
    createdAt: draftRecord.createdAt || empty.createdAt
  }
}

async function handlePersistDraft(draftRecord) {
  if (busy.value) return { ok: false, error: '正在保存，请稍候。' }
  busy.value = true
  try {
    const base = ensureBase(draftRecord)
    const nextPayload = saveDraft(base, draftRecord)
    const saved = await upsertQuoteRecord(nextPayload)
    return { ok: true, record: saved }
  } catch (error) {
    return { ok: false, error: friendlyError(error, 'admin') }
  } finally {
    busy.value = false
  }
}

async function handlePersistRound(draftRecord, actionId, options) {
  if (busy.value) return { ok: false, error: '正在保存，请稍候。' }
  busy.value = true
  try {
    const base = ensureBase(draftRecord)
    const nextRecord = recordRound(base, draftRecord, actionId, options)
    const saved = await upsertQuoteRecord(nextRecord)
    return { ok: true, record: saved }
  } catch (error) {
    return { ok: false, error: friendlyError(error, 'admin') }
  } finally {
    busy.value = false
  }
}

function openEditor(record) {
  editingRecord.value = JSON.parse(JSON.stringify(record))
  editorKey.value += 1
  view.value = 'editor'
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function newQuote(brand = '') {
  const record = createEmptyQuote()
  if (brand) record.brand = brand
  editingRecord.value = record
  editorKey.value += 1
  view.value = 'editor'
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

async function duplicateFrom(record) {
  if (busy.value) return
  const source = record || editingRecord.value
  if (!source) return
  const copy = duplicateQuote(source)
  busy.value = true
  try {
    const saved = await upsertQuoteRecord(copy)
    openEditor(saved)
    setMessage(`已复制为新一期草稿：${saved.brand || '未命名品牌'}。`)
  } catch (error) {
    setMessage('')
    loadError.value = friendlyError(error, 'admin')
  } finally {
    busy.value = false
  }
}

async function deleteFrom(record) {
  if (busy.value || !record) return
  if (!window.confirm(`确认删除「${record.brand || '未命名品牌'}」这份报价记录？正式台账不受影响。`)) return
  busy.value = true
  try {
    const token = await getAccessToken()
    if (!token) throw new Error('UNAUTHORIZED')
    await deleteQuoteRecord(token, record.id)
    records.value = records.value.filter((item) => item.id !== record.id)
    if (editingRecord.value?.id === record.id) {
      editingRecord.value = null
      view.value = 'list'
    }
    setMessage('已删除报价记录。')
  } catch (error) {
    loadError.value = friendlyError(error, 'admin')
  } finally {
    busy.value = false
  }
}

async function reauthorizeAll() {
  if (busy.value) return
  busy.value = true
  try {
    const token = await getAccessToken()
    if (!token) throw new Error('UNAUTHORIZED')
    let updatedCount = 0
    const nextRecords = []
    for (const record of records.value) {
      if (!record._cipher) {
        nextRecords.push(record)
        continue
      }
      try {
        const nextCipher = await refreshQuoteCipherRecipients(record._cipher, props.device)
        if (nextCipher === record._cipher) {
          nextRecords.push(record)
          continue
        }
        const saved = await saveQuoteRecord(token, record.id, {
          status: record.status || 'draft',
          cipher: nextCipher,
          expectedRevision: Number(record._revision || 1)
        })
        updatedCount += 1
        nextRecords.push({
          ...record,
          _revision: Number(saved?.revision || Number(record._revision || 1) + 1),
          _updatedAt: saved?.updatedAt || new Date().toISOString(),
          _cipher: saved?.cipher || nextCipher
        })
      } catch {
        nextRecords.push(record)
      }
    }
    records.value = sortRecords(nextRecords)
    if (unauthorized.value.length) {
      setMessage(`已刷新 ${updatedCount} 份报价的设备授权；另有 ${unauthorized.value.length} 份当前设备无权解密，需在原已授权设备上执行授权。`)
    } else {
      setMessage(updatedCount
        ? `已把 ${updatedCount} 份历史报价授权给当前全部已登记设备。`
        : '当前所有可解密报价已包含全部已登记设备的加密授权。')
    }
  } catch (error) {
    loadError.value = friendlyError(error, 'admin')
  } finally {
    busy.value = false
  }
}

function summaryFor(record) {
  let overrideCents = null
  if (record.minAcceptableTotal != null && String(record.minAcceptableTotal).trim() !== '') {
    try {
      overrideCents = cents(record.minAcceptableTotal)
    } catch {
      overrideCents = null
    }
  }
  const metrics = safeMetrics({
    rows: record.rows || [],
    brandOfferTotal: record.brandOffer,
    targetProfitRate: record.targetProfitRate,
    minProfitRate: record.minProfitRate,
    minAcceptableOverrideCents: overrideCents
  })
  const rounds = record.rounds || []
  const latest = rounds.length ? rounds[rounds.length - 1] : null
  return {
    metrics,
    latest,
    final: latest?.final || null,
    roundsCount: rounds.length
  }
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false })
}

function rosterCount(record) {
  return (record.rows || []).filter((row) => (row.listType || 'primary') !== 'backup').length
}

function rosterNames(record) {
  return (record.rows || [])
    .filter((row) => (row.listType || 'primary') !== 'backup')
    .map((row) => row.name)
    .filter(Boolean)
}

function openRounds(record) {
  selectedRoundsId.value = record.id
  view.value = 'rounds'
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function openHistory(brand) {
  selectedHistoryKey.value = normalizeBrand(brand)
  view.value = 'history'
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function switchTab(id) {
  if (id === 'new') {
    newQuote()
    return
  }
  view.value = id
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const statusCounts = computed(() => {
  const counts = { total: records.value.length, draft: 0, quoted: 0, negotiating: 0, won: 0, cancelled: 0, expired: 0 }
  for (const record of records.value) {
    counts[effectiveStatus(record)] = (counts[effectiveStatus(record)] || 0) + 1
  }
  return counts
})

const filteredRecords = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  return records.value.filter((record) => {
    const status = effectiveStatus(record)
    if (statusFilter.value !== 'all' && status !== statusFilter.value) return false
    if (!query) return true
    const blob = [
      record.brand,
      record.product,
      record.batch,
      ...(record.rows || []).map((row) => row.name)
    ].filter(Boolean).join(' ').toLowerCase()
    return blob.includes(query)
  })
})

const roundRecords = computed(() => records.value.filter((record) => (record.rounds || []).length > 0))
const selectedRoundsRecord = computed(() => (
  roundRecords.value.find((record) => record.id === selectedRoundsId.value)
  || roundRecords.value[0]
  || null
))

watch(roundRecords, (list) => {
  if (selectedRoundsId.value && list.some((record) => record.id === selectedRoundsId.value)) return
  selectedRoundsId.value = list[0]?.id || ''
}, { immediate: true })

const wonRecords = computed(() => records.value.filter((record) => effectiveStatus(record) === 'won'))

const historyGroups = computed(() => {
  const map = new Map()
  const addBrand = (brand) => {
    const key = normalizeBrand(brand)
    if (!key || map.has(key)) return
    map.set(key, brand)
  }
  for (const record of records.value) addBrand(record.brand)
  for (const deal of deals.value) addBrand(deal.brand)
  return [...map.entries()]
    .map(([key, brand]) => ({
      key,
      brand,
      history: buildBrandHistory({
        brand,
        quotes: records.value,
        deals: deals.value,
        reports: reports.value
      })
    }))
    .filter((item) => item.history.quotes.length || item.history.deals.length)
    .sort((a, b) => (
      (b.history.quotes.length + b.history.deals.length) - (a.history.quotes.length + a.history.deals.length)
      || a.brand.localeCompare(b.brand, 'zh-CN')
    ))
})

const selectedHistoryGroup = computed(() => (
  historyGroups.value.find((item) => item.key === selectedHistoryKey.value)
  || historyGroups.value[0]
  || null
))

watch(historyGroups, (list) => {
  if (selectedHistoryKey.value && list.some((item) => item.key === selectedHistoryKey.value)) return
  selectedHistoryKey.value = list[0]?.key || ''
}, { immediate: true })

onMounted(() => {
  loadAll()
})
</script>

<template>
  <section class="space-y-4 text-sm text-slate-800">
    <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
      <div class="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p class="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Owner · Commercial Desk</p>
          <h2 class="mt-2 text-2xl font-bold text-slate-900">商务报价与议价管理</h2>
          <p class="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
            管理对外报价、内部采购价与最终成交价，自动测算利润空间、保存多轮议价快照并沉淀同品牌历史合作。
            所有业务数据在浏览器用站长设备公钥加密后同步到 Supabase，普通管理员与成员不可见。
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn" :disabled="busy || loading" @click="refreshAll">刷新数据</button>
          <button type="button" class="btn" :disabled="busy || !records.length" @click="reauthorizeAll">刷新设备授权</button>
          <button type="button" class="btn btn-primary" :disabled="busy" @click="newQuote">＋ 新建报价</button>
        </div>
      </div>

      <div class="mt-3 flex flex-wrap gap-2 text-[11px]">
        <span class="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600">
          当前设备：{{ props.device.kid.slice(0, 18) }}… · 已登记设备 {{ activeDeviceCount }} 台
        </span>
        <span v-if="!registeredDevice" class="rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-800">
          当前设备公钥尚未登记到 data/ledger/keys/devices.json，请先运行 ledger:device add 并重新构建后刷新授权
        </span>
      </div>

      <p v-if="message" class="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs leading-6 text-emerald-800" role="status">{{ message }}</p>
      <p v-if="loadError" class="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs leading-6 text-rose-800" role="alert">{{ loadError }}</p>
      <p v-if="unauthorized.length" class="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-6 text-amber-900">
        本设备尚未获得 {{ unauthorized.length }} 份报价密文的解密授权。请在原已授权设备上使用「刷新设备授权」，或确认设备公钥已登记并重新加密。
      </p>
    </div>

    <div class="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm" role="tablist" aria-label="商务报价导航">
      <button
        v-for="tab in TABS"
        :key="tab.id"
        type="button"
        class="min-h-10 rounded-lg px-3 text-xs font-semibold transition-colors"
        :class="(view === tab.id || (tab.id === 'new' && view === 'editor')) ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'"
        @click="switchTab(tab.id)"
      >
        {{ tab.label }}
      </button>
    </div>

    <div v-if="loading" class="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">正在解密并加载报价数据…</div>

    <!-- 报价管理 -->
    <template v-else-if="view === 'list'">
      <div class="grid grid-cols-2 gap-3 md:grid-cols-6">
        <div class="rounded-xl border border-slate-200 bg-white p-3">
          <p class="text-xs text-slate-500">报价总数</p>
          <p class="mt-1 text-2xl font-bold text-slate-900">{{ statusCounts.total }}</p>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-3">
          <p class="text-xs text-slate-500">草稿 / 已报价</p>
          <p class="mt-1 text-2xl font-bold text-indigo-700">{{ statusCounts.draft }} / {{ statusCounts.quoted }}</p>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-3">
          <p class="text-xs text-slate-500">议价中</p>
          <p class="mt-1 text-2xl font-bold text-amber-700">{{ statusCounts.negotiating }}</p>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-3">
          <p class="text-xs text-slate-500">已成交</p>
          <p class="mt-1 text-2xl font-bold text-emerald-700">{{ statusCounts.won }}</p>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-3">
          <p class="text-xs text-slate-500">已取消</p>
          <p class="mt-1 text-2xl font-bold text-rose-700">{{ statusCounts.cancelled }}</p>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-3">
          <p class="text-xs text-slate-500">已过期</p>
          <p class="mt-1 text-2xl font-bold text-slate-600">{{ statusCounts.expired }}</p>
        </div>
      </div>

      <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div class="flex flex-1 flex-col gap-2 sm:flex-row">
            <label class="field sm:w-44">
              状态筛选
              <select v-model="statusFilter">
                <option v-for="item in STATUS_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
              </select>
            </label>
            <label class="field flex-1">
              搜索
              <input v-model="keyword" type="search" placeholder="品牌 / 产品 / 批次 / 博主昵称">
            </label>
          </div>
          <span class="text-xs text-slate-500">当前显示 {{ filteredRecords.length }} / {{ records.length }} 份报价</span>
        </div>

        <div v-if="filteredRecords.length === 0" class="mt-5 rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
          {{ records.length ? '没有匹配当前条件的报价。' : '还没有报价方案，点击「新建报价」开始。' }}
        </div>

        <div class="mt-4 space-y-3">
          <article v-for="record in filteredRecords" :key="record.id" class="rounded-xl border border-slate-200 p-4">
              <div class="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <h3 class="truncate text-base font-bold text-slate-900">{{ record.brand || '未命名品牌' }}</h3>
                    <span v-if="record.product" class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">{{ record.product }}</span>
                    <span v-if="record.batch" class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">{{ record.batch }}</span>
                    <span class="rounded-full px-2 py-0.5 text-[11px] font-semibold" :class="STATUS_BADGE[effectiveStatus(record)] || STATUS_BADGE.draft">
                      {{ statusText(record) }}
                    </span>
                  </div>
                  <p class="mt-1 text-xs text-slate-500">
                    {{ rosterCount(record) }} 位正式博主 · {{ rosterNames(record).slice(0, 5).join('、') }}{{ rosterNames(record).length > 5 ? ' 等' : '' }}
                  </p>
                  <p class="mt-1 text-[11px] text-slate-400">
                    最近更新 {{ formatDate(timestamp(record)) }} · 议价快照 {{ summaryFor(record).roundsCount }} 轮
                  </p>
                </div>
                <div class="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4">
                  <div class="rounded-lg bg-slate-50 px-3 py-2">
                    <p class="text-[10px] text-slate-500">报价总额</p>
                    <p class="text-sm font-semibold text-slate-900 tabular-nums">{{ summaryFor(record).metrics.ok ? money(summaryFor(record).metrics.total) : '—' }}</p>
                  </div>
                  <div class="rounded-lg bg-slate-50 px-3 py-2">
                    <p class="text-[10px] text-slate-500">采购成本</p>
                    <p class="text-sm font-semibold text-slate-900 tabular-nums">{{ summaryFor(record).metrics.ok && summaryFor(record).metrics.costKnown ? money(summaryFor(record).metrics.cost) : '待补齐' }}</p>
                  </div>
                  <div class="rounded-lg bg-slate-50 px-3 py-2">
                    <p class="text-[10px] text-slate-500">预计毛利</p>
                    <p class="text-sm font-semibold text-slate-900 tabular-nums">{{ summaryFor(record).final ? money(summaryFor(record).final.grossProfit) : (summaryFor(record).metrics.ok ? money(summaryFor(record).metrics.grossProfit) : '—') }}</p>
                  </div>
                  <div class="rounded-lg bg-slate-50 px-3 py-2">
                    <p class="text-[10px] text-slate-500">毛利率</p>
                    <p class="text-sm font-semibold tabular-nums" :class="summaryFor(record).metrics.ok && summaryFor(record).metrics.belowFloor ? 'text-rose-700' : 'text-slate-900'">
                      {{ summaryFor(record).final ? formatPercent(summaryFor(record).final.marginRate) : (summaryFor(record).metrics.ok ? formatPercent(summaryFor(record).metrics.marginRate) : '—') }}
                    </p>
                  </div>
                </div>
              </div>
              <div class="mt-3 flex flex-wrap gap-2">
                <button type="button" class="btn btn-primary" @click="openEditor(record)">编辑 / 继续议价</button>
                <button type="button" class="btn" :disabled="!summaryFor(record).roundsCount" @click="openRounds(record)">查看议价</button>
                <button type="button" class="btn" @click="duplicateFrom(record)">复制为新一期</button>
                <button v-if="record.brand" type="button" class="btn" @click="openHistory(record.brand)">客户合作历史</button>
                <button type="button" class="btn !border-rose-200 !text-rose-700 hover:!bg-rose-50" @click="deleteFrom(record)">删除</button>
              </div>
          </article>
        </div>
      </div>
    </template>

    <!-- 新建 / 编辑 -->
    <template v-else-if="view === 'editor' && editingRecord">
      <QuoteEditor
        :key="editorKey"
        :initial-record="editingRecord"
        :records="records"
        :deals="deals"
        :reports="reports"
        :busy="busy"
        :persist-draft="handlePersistDraft"
        :persist-round="handlePersistRound"
        @back="view = 'list'; editingRecord = null"
        @duplicate="duplicateFrom"
      />
    </template>

    <!-- 议价记录 -->
    <template v-else-if="view === 'rounds'">
      <div v-if="roundRecords.length === 0" class="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        暂无议价记录。在报价编辑页记录首次报价或品牌还价后，会在这里沉淀历史快照。
      </div>
      <div v-else class="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside class="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <h3 class="px-1 text-sm font-bold text-slate-900">选择报价方案</h3>
          <div class="mt-2 space-y-2">
            <button
              v-for="record in roundRecords"
              :key="record.id"
              type="button"
              class="w-full rounded-xl border px-3 py-2 text-left transition-colors"
              :class="selectedRoundsRecord?.id === record.id ? 'border-indigo-300 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'"
              @click="selectedRoundsId = record.id"
            >
              <p class="flex items-center justify-between gap-2">
                <span class="truncate font-semibold text-slate-900">{{ record.brand || '未命名品牌' }}</span>
                <span class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold" :class="STATUS_BADGE[effectiveStatus(record)] || STATUS_BADGE.draft">{{ statusText(record) }}</span>
              </p>
              <p class="mt-1 text-[11px] text-slate-500">{{ record.product || '—' }} · {{ (record.rounds || []).length }} 轮 · {{ formatDate(timestamp(record)) }}</p>
            </button>
          </div>
        </aside>
        <div class="min-w-0 space-y-3">
          <div v-if="selectedRoundsRecord" class="flex flex-wrap gap-2">
            <button type="button" class="btn btn-primary" @click="openEditor(selectedRoundsRecord)">打开方案继续议价</button>
            <button type="button" class="btn" @click="duplicateFrom(selectedRoundsRecord)">复制为新一期</button>
          </div>
          <QuoteRoundHistory v-if="selectedRoundsRecord" :record="selectedRoundsRecord" />
        </div>
      </div>
    </template>

    <!-- 历史成交 -->
    <template v-else-if="view === 'won'">
      <div v-if="wonRecords.length === 0" class="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        暂无已成交报价。在报价编辑页选择「最终确认成交」后会归档到这里。
      </div>
      <div v-else class="space-y-3">
        <article v-for="record in wonRecords" :key="record.id" class="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm md:p-5">
          <template v-if="summaryFor(record)">
            <div class="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h3 class="text-lg font-bold text-slate-900">{{ record.brand }}</h3>
                  <span v-if="record.product" class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">{{ record.product }}</span>
                  <span class="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">已成交</span>
                  <span v-if="record.linkedDealId" class="rounded-full bg-indigo-50 px-2 py-0.5 font-mono text-[11px] text-indigo-700">{{ record.linkedDealId }}</span>
                </div>
                <p class="mt-1 text-xs text-slate-500">
                  {{ rosterCount(record) }} 位正式博主 · {{ rosterNames(record).join('、') }}
                </p>
                <p class="mt-1 text-[11px] text-slate-400">成交时间 {{ formatDate(summaryFor(record).latest?.at || timestamp(record)) }} · 共 {{ summaryFor(record).roundsCount }} 轮议价</p>
              </div>
              <div class="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4">
                <div class="rounded-lg bg-emerald-50 px-3 py-2">
                  <p class="text-[10px] text-emerald-700">首次报价</p>
                  <p class="text-sm font-semibold text-emerald-950 tabular-nums">{{ money((record.rounds || [])[0]?.metrics?.total) }}</p>
                </div>
                <div class="rounded-lg bg-emerald-50 px-3 py-2">
                  <p class="text-[10px] text-emerald-700">最终成交价</p>
                  <p class="text-sm font-semibold text-emerald-950 tabular-nums">{{ money(summaryFor(record).latest?.dealTotal ?? summaryFor(record).final?.total) }}</p>
                </div>
                <div class="rounded-lg bg-emerald-50 px-3 py-2">
                  <p class="text-[10px] text-emerald-700">利润 / 毛利率</p>
                  <p class="text-sm font-semibold text-emerald-950 tabular-nums">{{ money(summaryFor(record).final?.grossProfit) }} · {{ formatPercent(summaryFor(record).final?.marginRate) }}</p>
                </div>
                <div class="rounded-lg bg-emerald-50 px-3 py-2">
                  <p class="text-[10px] text-emerald-700">平均单价</p>
                  <p class="text-sm font-semibold text-emerald-950 tabular-nums">{{ money(summaryFor(record).latest?.metrics?.average) }}</p>
                </div>
              </div>
            </div>
            <div class="mt-3 flex flex-wrap gap-2">
              <button type="button" class="btn btn-primary" @click="openEditor(record)">查看 / 导出</button>
              <button type="button" class="btn" @click="openRounds(record)">议价记录</button>
              <button type="button" class="btn" @click="duplicateFrom(record)">复制为新一期</button>
              <button v-if="record.brand" type="button" class="btn" @click="openHistory(record.brand)">客户合作历史</button>
              <a href="/tob/internal" class="btn">前往数据台账</a>
            </div>
          </template>
        </article>
      </div>
    </template>

    <!-- 客户合作历史 -->
    <template v-else-if="view === 'history'">
      <div v-if="historyGroups.length === 0" class="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        暂无客户合作历史。录入报价或同步合作台账后会按品牌聚合展示。
      </div>
      <div v-else class="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside class="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <h3 class="px-1 text-sm font-bold text-slate-900">客户品牌</h3>
          <div class="mt-2 space-y-2">
            <button
              v-for="group in historyGroups"
              :key="group.key"
              type="button"
              class="w-full rounded-xl border px-3 py-2 text-left transition-colors"
              :class="selectedHistoryGroup?.key === group.key ? 'border-indigo-300 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'"
              @click="selectedHistoryKey = group.key"
            >
              <p class="truncate font-semibold text-slate-900">{{ group.history.quotes[0]?.brand || group.brand }}</p>
              <p class="mt-1 text-[11px] text-slate-500">报价 {{ group.history.summary.quoteCount }} 份 · 台账 {{ group.history.summary.dealCount }} 条 · 成交 {{ group.history.summary.wonCount }}</p>
            </button>
          </div>
        </aside>

        <div v-if="selectedHistoryGroup" class="min-w-0 space-y-4">
          <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 class="text-xl font-bold text-slate-900">{{ selectedHistoryGroup.history.quotes[0]?.brand || selectedHistoryGroup.brand }}</h3>
                <p class="mt-1 text-xs text-slate-500">
                  历史报价 {{ selectedHistoryGroup.history.summary.quoteCount }} 份 ·
                  历史成交 {{ selectedHistoryGroup.history.summary.wonCount }} 份 ·
                  台账合作 {{ selectedHistoryGroup.history.summary.dealCount }} 条 ·
                  关联报告 {{ selectedHistoryGroup.history.summary.reportCount }} 份 ·
                  报告阅读 {{ selectedHistoryGroup.history.summary.totalReads.toLocaleString('zh-CN') }}
                </p>
              </div>
              <button type="button" class="btn btn-primary" @click="newQuote(selectedHistoryGroup.history.quotes[0]?.brand || selectedHistoryGroup.brand)">＋ 新建本期报价</button>
            </div>
            <p v-if="selectedHistoryGroup.history.previousBloggers.length" class="mt-3 text-xs leading-6 text-slate-600">
              <span class="font-semibold text-slate-800">历史已合作博主：</span>{{ selectedHistoryGroup.history.previousBloggers.join('、') }}
            </p>
          </section>

          <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
            <h4 class="text-base font-bold text-slate-900">历史报价与议价</h4>
            <div v-if="selectedHistoryGroup.history.quotes.length === 0" class="mt-3 text-xs text-slate-500">暂无报价记录。</div>
            <div v-else class="mt-3 space-y-2">
              <article v-for="item in selectedHistoryGroup.history.quotes" :key="item.id" class="rounded-xl border border-slate-200 p-3">
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                      {{ item.product || '未命名产品' }}
                      <span class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">{{ item.batch || '未分期' }}</span>
                      <span class="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] text-indigo-700">{{ item.status }}</span>
                    </p>
                    <p class="mt-1 text-xs text-slate-500">
                      人员：{{ item.roster.join('、') || '—' }}
                    </p>
                    <p class="mt-1 text-xs text-slate-600">
                      首次报价 {{ money(item.firstTotal) }} · 最终成交/报价 {{ money(item.finalTotal) }} ·
                      议价幅度 {{ money(item.concession) }}（{{ formatPercent(item.concessionRate) }}） ·
                      历史均价 {{ money(item.averagePrice) }} · 利润 {{ money(item.profit) }} / {{ formatPercent(item.marginRate) }}
                    </p>
                  </div>
                  <div class="flex flex-wrap gap-2">
                    <button type="button" class="btn" @click="openEditor(records.find((record) => record.id === item.id))">查看方案</button>
                    <button type="button" class="btn btn-primary" @click="duplicateFrom(records.find((record) => record.id === item.id))">复制为新一期</button>
                  </div>
                </div>
              </article>
            </div>
          </section>

          <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
            <h4 class="text-base font-bold text-slate-900">台账合作与履约效果</h4>
            <div v-if="selectedHistoryGroup.history.deals.length === 0" class="mt-3 text-xs text-slate-500">合作台账中暂无该品牌记录。</div>
            <div v-else class="mt-3 overflow-x-auto">
              <table class="min-w-full text-xs">
                <thead class="bg-slate-50 text-slate-500">
                  <tr>
                    <th class="px-3 py-2 text-left">合作编码</th>
                    <th class="px-3 py-2 text-left">品牌</th>
                    <th class="px-3 py-2 text-left">服务</th>
                    <th class="px-3 py-2 text-left">进度</th>
                    <th class="px-3 py-2 text-left">备注</th>
                    <th class="px-3 py-2 text-left">最近沟通</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="deal in selectedHistoryGroup.history.deals" :key="deal.id" class="border-t border-slate-100">
                    <td class="px-3 py-2 font-mono text-slate-700">{{ deal.id }}</td>
                    <td class="px-3 py-2 font-medium text-slate-900">{{ deal.brand }}</td>
                    <td class="px-3 py-2">{{ deal.service }}</td>
                    <td class="px-3 py-2">{{ deal.progress }}</td>
                    <td class="px-3 py-2 text-slate-500">{{ deal.remark || '—' }}</td>
                    <td class="px-3 py-2 text-slate-500">{{ deal.updatedAt || '—' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="selectedHistoryGroup.history.reports.length" class="mt-4 space-y-2">
              <h5 class="text-sm font-semibold text-slate-900">关联推广报告效果</h5>
              <article v-for="report in selectedHistoryGroup.history.reports" :key="report.id" class="rounded-xl border border-slate-200 p-3 text-xs">
                <p class="font-semibold text-slate-900">{{ report.project || report.title }} · {{ report.author || '—' }}</p>
                <p class="mt-1 text-slate-500">
                  {{ report.publishedAt ? formatDate(report.publishedAt) : '—' }} ·
                  阅读 {{ Number(report.stats?.reads || 0).toLocaleString('zh-CN') }} ·
                  点赞 {{ Number(report.stats?.likes || 0).toLocaleString('zh-CN') }} ·
                  收藏 {{ Number(report.stats?.favorites || 0).toLocaleString('zh-CN') }} ·
                  评论 {{ Number(report.stats?.comments || 0).toLocaleString('zh-CN') }} ·
                  转发 {{ Number(report.stats?.shares || 0).toLocaleString('zh-CN') }}
                </p>
              </article>
            </div>
          </section>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.btn { @apply inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50; }
.btn-primary { @apply border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700; }
.field { @apply block text-xs font-medium text-slate-600; }
.field :is(input, select, textarea) { @apply mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-normal text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50; }
</style>
