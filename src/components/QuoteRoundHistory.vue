<script setup>
import { computed, ref, watch } from 'vue'
import { cents, compareRounds, formatPercent, money } from '../utils/quotes.js'

const props = defineProps({
  record: { type: Object, required: true }
})

const rounds = computed(() => props.record?.rounds || [])
const timeline = computed(() => rounds.value
  .map((round, index) => ({ round, index }))
  .reverse())

const fromIndex = ref(0)
const toIndex = ref(0)

watch(rounds, (list) => {
  if (!list.length) {
    fromIndex.value = 0
    toIndex.value = 0
    return
  }
  toIndex.value = list.length - 1
  fromIndex.value = Math.max(0, list.length - 2)
}, { immediate: true })

const comparison = computed(() => {
  if (rounds.value.length < 2) return null
  const from = rounds.value[fromIndex.value]
  const to = rounds.value[toIndex.value]
  if (!from || !to) return null
  return compareRounds(from, to)
})

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN')
}

function signedMoney(amount) {
  if (amount == null) return '—'
  const prefix = amount > 0 ? '+' : ''
  return prefix + money(amount)
}

function signedPercent(value) {
  if (value == null) return '—'
  const prefix = value > 0 ? '+' : ''
  return prefix + formatPercent(value)
}

function roundAmount(round) {
  return round?.final?.total ?? round?.dealTotal ?? round?.brandOfferTotal ?? round?.metrics?.total
}

function rowAmount(value) {
  if (value === '' || value == null) return null
  try {
    return cents(value)
  } catch {
    return null
  }
}
</script>

<template>
  <section class="rounded-2xl border border-slate-200 bg-white p-4 md:p-5">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-base font-bold text-slate-900">议价历史与版本快照</h3>
        <p class="mt-1 text-xs text-slate-500">每一轮独立保存时间、人员、个人报价、总价、成本、利润及沟通备注。</p>
      </div>
      <span class="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
        共 {{ rounds.length }} 轮
      </span>
    </div>

    <div v-if="rounds.length === 0" class="mt-4 rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
      还没有议价记录。保存首次报价后，每次还价、换人、调整交付或成交都会生成独立快照。
    </div>

    <template v-else>
      <div v-if="comparison" class="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
        <div class="flex flex-wrap items-end gap-3">
          <label class="text-xs font-medium text-slate-600">
            对比基准
            <select v-model.number="fromIndex" class="mt-1 block h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700">
              <option v-for="(round, index) in rounds" :key="round.id || index" :value="index">
                第 {{ index + 1 }} 轮 · {{ round.action }} · {{ formatTime(round.at) }}
              </option>
            </select>
          </label>
          <label class="text-xs font-medium text-slate-600">
            对比目标
            <select v-model.number="toIndex" class="mt-1 block h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700">
              <option v-for="(round, index) in rounds" :key="round.id || index" :value="index">
                第 {{ index + 1 }} 轮 · {{ round.action }} · {{ formatTime(round.at) }}
              </option>
            </select>
          </label>
        </div>

        <div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div class="rounded-lg border border-slate-200 bg-white p-3">
            <p class="text-xs text-slate-500">总价变化</p>
            <p class="mt-1 text-lg font-bold text-slate-900 tabular-nums">{{ signedMoney(comparison.totalDelta) }}</p>
            <p class="text-xs text-slate-500">变化率 {{ signedPercent(comparison.totalChangeRate) }}</p>
          </div>
          <div class="rounded-lg border border-slate-200 bg-white p-3">
            <p class="text-xs text-slate-500">让利金额 / 比例</p>
            <p class="mt-1 text-lg font-bold text-rose-700 tabular-nums">{{ money(comparison.concession) }}</p>
            <p class="text-xs text-slate-500">{{ formatPercent(comparison.concessionRate) }}</p>
          </div>
          <div class="rounded-lg border border-slate-200 bg-white p-3">
            <p class="text-xs text-slate-500">利润变化</p>
            <p class="mt-1 text-lg font-bold tabular-nums" :class="(comparison.profitDelta ?? 0) < 0 ? 'text-rose-700' : 'text-emerald-700'">
              {{ signedMoney(comparison.profitDelta) }}
            </p>
            <p class="text-xs text-slate-500">毛利率 {{ signedPercent(comparison.marginDelta) }}</p>
          </div>
          <div class="rounded-lg border border-slate-200 bg-white p-3">
            <p class="text-xs text-slate-500">人均 / 人数变化</p>
            <p class="mt-1 text-lg font-bold text-slate-900 tabular-nums">{{ signedMoney(comparison.averageDelta) }}</p>
            <p class="text-xs text-slate-500">人数 {{ comparison.countDelta > 0 ? '+' : '' }}{{ comparison.countDelta }}</p>
          </div>
        </div>

        <div class="mt-3 space-y-1 text-xs leading-6 text-slate-600">
          <p v-if="comparison.brandOfferDelta != null">品牌还价变化：{{ signedMoney(comparison.brandOfferDelta) }}</p>
          <p v-if="comparison.dealDelta != null">成交价变化：{{ signedMoney(comparison.dealDelta) }}</p>
          <p v-if="comparison.deliveryChanged">交付范围 / 平台 / 内容形式有调整</p>
          <p v-if="comparison.added.length">新增博主：{{ comparison.added.map((row) => row.name).join('、') }}</p>
          <p v-if="comparison.removed.length">移除博主：{{ comparison.removed.map((row) => row.name).join('、') }}</p>
          <p v-if="comparison.changed.length">
            个人变化：
            <span v-for="(item, idx) in comparison.changed" :key="item.name">
              {{ idx ? '；' : '' }}{{ item.name }}
              <template v-if="item.priceDelta != null"> 报价 {{ signedMoney(item.priceDelta) }}</template>
              <template v-if="item.costDelta != null"> 成本 {{ signedMoney(item.costDelta) }}</template>
            </span>
          </p>
        </div>
      </div>

      <div class="mt-4 space-y-3">
        <details v-for="item in timeline" :key="item.round.id || item.index" class="rounded-xl border border-slate-200 bg-slate-50/60 p-3" :open="item.index === rounds.length - 1">
          <summary class="cursor-pointer list-none">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <span class="rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white">第 {{ item.index + 1 }} 轮</span>
                <span class="font-semibold text-slate-900">{{ item.round.action }}</span>
                <span v-if="item.round.paused" class="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">暂缓</span>
                <span class="text-xs text-slate-500">{{ formatTime(item.round.at) }}</span>
              </div>
              <span class="font-semibold text-indigo-700 tabular-nums">{{ money(roundAmount(item.round)) }}</span>
            </div>
          </summary>
          <div class="mt-3 space-y-3">
            <div class="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div class="rounded-lg bg-white p-2">
                <p class="text-slate-500">当时报价</p>
                <p class="mt-1 font-semibold text-slate-900">{{ money(item.round.metrics?.total) }}</p>
              </div>
              <div class="rounded-lg bg-white p-2">
                <p class="text-slate-500">采购成本</p>
                <p class="mt-1 font-semibold text-slate-900">{{ money(item.round.metrics?.cost) }}</p>
              </div>
              <div class="rounded-lg bg-white p-2">
                <p class="text-slate-500">毛利 / 毛利率</p>
                <p class="mt-1 font-semibold text-slate-900">{{ money(item.round.final?.grossProfit ?? item.round.metrics?.grossProfit) }} · {{ formatPercent(item.round.final?.marginRate ?? item.round.metrics?.marginRate) }}</p>
              </div>
              <div class="rounded-lg bg-white p-2">
                <p class="text-slate-500">品牌还价 / 成交</p>
                <p class="mt-1 font-semibold text-slate-900">{{ money(item.round.brandOfferTotal) }} / {{ money(item.round.dealTotal) }}</p>
              </div>
            </div>
            <p v-if="item.round.deliveryRequirements" class="rounded-lg bg-white px-3 py-2 text-xs leading-6 text-slate-600">
              交付要求：{{ item.round.deliveryRequirements }}
            </p>
            <div class="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table class="min-w-full text-xs">
                <thead class="bg-slate-50 text-slate-500">
                  <tr>
                    <th class="px-3 py-2 text-left">名单</th>
                    <th class="px-3 py-2 text-left">博主</th>
                    <th class="px-3 py-2 text-right">报价</th>
                    <th class="px-3 py-2 text-right">成本</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in item.round.rows || []" :key="row.key || row.name" class="border-t border-slate-100">
                    <td class="px-3 py-1.5">
                      <span :class="(row.listType || 'primary') === 'backup' ? 'text-amber-700' : 'text-emerald-700'">
                        {{ (row.listType || 'primary') === 'backup' ? '备选' : '正式' }}
                      </span>
                    </td>
                    <td class="px-3 py-1.5 font-medium text-slate-800">{{ row.name }}</td>
                    <td class="px-3 py-1.5 text-right tabular-nums">{{ money(rowAmount(row.price)) }}</td>
                    <td class="px-3 py-1.5 text-right tabular-nums">{{ row.cost === '' || row.cost == null ? '待定' : money(rowAmount(row.cost)) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-if="item.round.note" class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-6 text-amber-900">
              沟通备注（内部）：{{ item.round.note }}
            </p>
          </div>
        </details>
      </div>
    </template>
  </section>
</template>
