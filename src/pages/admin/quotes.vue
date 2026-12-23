<script setup>
import { onMounted, ref } from 'vue'
import AppNav from '../../components/AppNav.vue'
import { SITE_ADMIN_CONTENT_SHELL } from '../../constants/siteLayout.js'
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
const settlementDialogOpen = ref(false)
const initialized = ref(false)

function openUnlockDialog() {
  settlementDialogOpen.value = true
}

function closeUnlockDialog() {
  settlementDialogOpen.value = false
  passphraseInput.value = ''
}

function unlock() {
  const value = passphraseInput.value.trim()
  if (!value) return
  storeSettlementPassphrase(value)
  settlementPassphrase.value = value
  passphraseInput.value = ''
  closeUnlockDialog()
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

    <section :class="[SITE_ADMIN_CONTENT_SHELL, 'py-8 md:py-10']">
      <AdminConsoleNav class="mb-5" />

      <div class="mb-5 rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm md:p-5">
        <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div class="min-w-0">
            <h1 class="text-2xl font-bold tracking-tight text-slate-950 md:text-3xl">商务报价</h1>
            <p class="mt-1.5 text-sm text-slate-600">
              报价管理、阶梯定价、多轮议价、利润测算、导出与客户历史沉淀。
            </p>
          </div>
          <div v-if="initialized && !authLoading && isAdmin" class="flex flex-wrap items-center gap-2">
            <button
              v-if="settlementPassphrase"
              type="button"
              class="inline-flex h-9 shrink-0 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 hover:bg-slate-50"
              @click="lock"
            >
              锁定金额
            </button>
            <button
              v-else
              type="button"
              class="inline-flex h-9 shrink-0 items-center rounded-lg bg-amber-600 px-3 text-sm font-semibold text-white hover:bg-amber-700"
              @click="openUnlockDialog"
            >
              解锁金额
            </button>
            <router-link
              to="/admin/ledger"
              class="inline-flex h-9 shrink-0 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              数据台账
            </router-link>
          </div>
        </div>
      </div>

      <div v-if="authLoading || !initialized" class="rounded-2xl border border-indigo-100 bg-white p-6 text-sm text-slate-600">
        正在验证账号权限并加载商务报价…
      </div>

      <div v-else-if="!settlementPassphrase" class="rounded-2xl border border-dashed border-amber-200 bg-amber-50/50 p-8 text-center">
        <p class="text-sm font-medium text-amber-950">报价与成本金额已隐藏</p>
        <p class="mt-2 text-sm text-amber-900/80">点击右上角「解锁金额」输入站长口令（本机记住，与登录密码不同）。</p>
      </div>

      <QuoteDesk v-else :passphrase="settlementPassphrase" />
    </section>

    <div
      v-if="settlementDialogOpen"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      @click.self="closeUnlockDialog"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quotes-unlock-title"
        class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
        @keydown.esc="closeUnlockDialog"
      >
        <h2 id="quotes-unlock-title" class="text-lg font-bold text-slate-900">解锁结算金额</h2>
        <p class="mt-2 text-sm leading-6 text-slate-600">口令仅用于在本机解密报价中的成本字段，成功后会记住本设备。</p>
        <form class="mt-4 space-y-3" @submit.prevent="unlock">
          <input
            v-model="passphraseInput"
            type="password"
            autocomplete="current-password"
            placeholder="站长口令"
            class="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
          <div class="flex justify-end gap-2">
            <button
              type="button"
              class="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              @click="closeUnlockDialog"
            >
              取消
            </button>
            <button
              type="submit"
              class="inline-flex h-10 items-center rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
              :disabled="!passphraseInput.trim()"
            >
              确认解锁
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>