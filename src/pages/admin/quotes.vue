<script setup>
import { onMounted, ref } from 'vue'
import AppNav from '../../components/AppNav.vue'
import { SITE_CONTENT_SHELL } from '../../constants/siteLayout.js'
import AdminConsoleNav from '../../components/AdminConsoleNav.vue'
import QuoteDesk from '../../components/QuoteDesk.vue'
import { useAuth } from '../../composables/useAuth.js'
import {
  clearSettlementPassphrase,
  getStoredSettlementPassphrase,
  storeSettlementPassphrase
} from '../../utils/settlementPassphrase.js'

const { initAuth, isAdmin, loading: authLoading } = useAuth()
const passphraseInput = ref('')
const settlementPassphrase = ref('')
const initialized = ref(false)

function unlock() {
  const value = passphraseInput.value.trim()
  if (!value) return
  storeSettlementPassphrase(value)
  settlementPassphrase.value = value
  passphraseInput.value = ''
}

function lock() {
  clearSettlementPassphrase()
  settlementPassphrase.value = ''
}

onMounted(async () => {
  await initAuth()
  if (isAdmin.value) {
    const stored = getStoredSettlementPassphrase()
    if (stored) settlementPassphrase.value = stored
  }
  initialized.value = true
})
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50 to-blue-100">
    <AppNav />

    <section :class="[SITE_CONTENT_SHELL, 'py-8 md:py-10']">
      <AdminConsoleNav class="mb-5" />
      <div class="mb-5">
        <h1 class="text-2xl font-bold tracking-tight text-slate-950 md:text-3xl">商务报价</h1>
        <p class="mt-2 text-sm text-slate-600">
          报价管理、阶梯定价、多轮议价、利润测算、导出与客户历史沉淀。
        </p>
      </div>

      <div v-if="authLoading || !initialized" class="rounded-2xl border border-indigo-100 bg-white p-6 text-sm text-slate-600">
        正在验证账号权限并加载商务报价…
      </div>

      <div v-else-if="!settlementPassphrase" class="rounded-2xl border border-amber-200 bg-white p-5 md:p-6">
        <h2 class="text-lg font-bold text-slate-900">输入站长口令</h2>
        <p class="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          报价与采购成本仅站长可见，输入口令后可在任意设备查看。
        </p>
        <form class="mt-4 flex max-w-md flex-col gap-2 sm:flex-row" @submit.prevent="unlock">
          <input
            v-model="passphraseInput"
            type="password"
            autocomplete="current-password"
            placeholder="站长口令"
            class="h-10 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
          <button
            type="submit"
            class="inline-flex h-10 items-center justify-center rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
            :disabled="!passphraseInput.trim()"
          >
            解锁金额
          </button>
        </form>
        <div class="mt-4">
          <router-link to="/admin/ledger" class="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            前往站长数据台账
          </router-link>
        </div>
      </div>

      <template v-else>
        <div class="mb-3 flex justify-end">
          <button type="button" class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50" @click="lock">
            锁定金额
          </button>
        </div>
        <QuoteDesk :passphrase="settlementPassphrase" />
      </template>
    </section>
  </div>
</template>
