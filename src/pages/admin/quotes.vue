<script setup>
import { onMounted, ref, shallowRef } from 'vue'
import AppNav from '../../components/AppNav.vue'
import AdminConsoleNav from '../../components/AdminConsoleNav.vue'
import QuoteDesk from '../../components/QuoteDesk.vue'
import { useAuth } from '../../composables/useAuth.js'
import {
  createSettlementDeviceKey,
  getDefaultDeviceLabel,
  getSettlementDeviceKey,
  toPublicDeviceConfig
} from '../../utils/settlementDeviceKey.js'

const { initAuth, isAdmin, user, loading: authLoading } = useAuth()
const settlementDevice = shallowRef(null)
const isSettingUpDevice = ref(false)
const initialized = ref(false)
const deviceError = ref('')

async function prepareDevice() {
  if (!user.value?.id) return
  try {
    settlementDevice.value = await getSettlementDeviceKey(user.value.id)
  } catch {
    deviceError.value = '当前浏览器无法加载金额数据。'
  }
}

async function setupSettlementDevice() {
  if (!user.value?.id || isSettingUpDevice.value) return
  isSettingUpDevice.value = true
  deviceError.value = ''
  try {
    settlementDevice.value = await createSettlementDeviceKey(user.value.id, getDefaultDeviceLabel())
    downloadSettlementPublicKey()
  } catch {
    deviceError.value = '启用失败，请重试。'
  } finally {
    isSettingUpDevice.value = false
  }
}

function downloadSettlementPublicKey() {
  if (!settlementDevice.value) return
  const config = toPublicDeviceConfig(settlementDevice.value)
  const blob = new Blob([`${JSON.stringify(config, null, 2)}\n`], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `settlement-device-${config.kid.replace(/[^a-zA-Z0-9_-]/g, '_')}.public.json`
  link.click()
  URL.revokeObjectURL(url)
}

onMounted(async () => {
  await initAuth()
  if (isAdmin.value) await prepareDevice()
  initialized.value = true
})
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50 to-blue-100">
    <AppNav />

    <section class="mx-auto max-w-[1500px] px-3 py-6 sm:px-5 lg:px-6 lg:py-8">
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

      <div v-else-if="!settlementDevice" class="rounded-2xl border border-amber-200 bg-white p-5 md:p-6">
        <h2 class="text-lg font-bold text-slate-900">需要启用金额查看</h2>
        <p class="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          报价与采购成本仅管理员可见，并会自动同步保存。
        </p>
        <p v-if="deviceError" class="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-800">{{ deviceError }}</p>
        <div class="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            class="inline-flex h-10 items-center rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
            :disabled="isSettingUpDevice"
            @click="setupSettlementDevice"
          >
            {{ isSettingUpDevice ? '正在启用…' : '启用金额查看' }}
          </button>
          <router-link to="/admin/ledger" class="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            前往站长数据台账
          </router-link>
        </div>
      </div>

      <QuoteDesk v-else :key="settlementDevice.kid" :device="settlementDevice" />
    </section>
  </div>
</template>
