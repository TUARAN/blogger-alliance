<script setup>
import { onMounted, ref, shallowRef } from 'vue'
import AppNav from '../../components/AppNav.vue'
import QuoteDesk from '../../components/QuoteDesk.vue'
import { useAuth } from '../../composables/useAuth.js'
import { AUTH_COPY } from '../../utils/authMessages.js'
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
    deviceError.value = '当前浏览器不支持设备密钥，无法读取报价数据。'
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
    deviceError.value = '设备密钥生成失败，请使用最新版浏览器重试。'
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
      <div class="mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <router-link to="/workspace" class="text-xs font-semibold text-slate-600 hover:text-indigo-700">← 返回联盟中心</router-link>
          <h1 class="mt-2 text-2xl font-bold tracking-tight text-slate-950 md:text-3xl">商务报价</h1>
          <p class="mt-2 text-sm text-slate-600">
            内部工作台 · 报价管理、阶梯定价、多轮议价、利润测算、导出与客户历史沉淀。
          </p>
        </div>
        <span class="inline-flex w-fit items-center rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
          仅管理员（站长）可见 · 含完整商务金额
        </span>
      </div>

      <div v-if="authLoading || !initialized" class="rounded-2xl border border-indigo-100 bg-white p-6 text-sm text-slate-600">
        正在验证账号权限并加载商务报价…
      </div>

      <div v-else-if="!isAdmin" class="rounded-2xl border border-amber-200 bg-amber-50 p-5 md:p-6">
        <h2 class="mb-2 text-lg font-semibold text-amber-950">{{ AUTH_COPY.adminAccessDeniedTitle }}</h2>
        <p class="mb-3 text-sm text-amber-800">{{ AUTH_COPY.adminAccessDeniedBody }}</p>
        <router-link to="/workspace" class="inline-flex h-10 items-center rounded-lg bg-amber-700 px-4 text-sm font-semibold text-white hover:bg-amber-800">
          返回联盟中心
        </router-link>
      </div>

      <div v-else-if="!settlementDevice" class="rounded-2xl border border-amber-200 bg-white p-5 md:p-6">
        <h2 class="text-lg font-bold text-slate-900">需要启用本设备密钥</h2>
        <p class="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          报价与采购成本在浏览器端用站长设备公钥加密，只有持有本机不可导出私钥的受信任设备才能解密查看。
          启用后会下载一份设备公钥，请按 data/ledger 规范登记到设备清单。
        </p>
        <p v-if="deviceError" class="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-800">{{ deviceError }}</p>
        <div class="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            class="inline-flex h-10 items-center rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
            :disabled="isSettingUpDevice"
            @click="setupSettlementDevice"
          >
            {{ isSettingUpDevice ? '正在生成密钥…' : '🔐 启用本设备' }}
          </button>
          <router-link to="/tob/internal" class="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            前往数据台账
          </router-link>
        </div>
      </div>

      <template v-else>
        <div class="mb-3 flex flex-wrap gap-2">
          <button type="button" class="inline-flex h-9 items-center rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100" @click="downloadSettlementPublicKey">
            导出当前设备公钥
          </button>
          <router-link to="/tob/internal" class="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            数据台账
          </router-link>
        </div>
        <QuoteDesk :key="settlementDevice.kid" :device="settlementDevice" />
      </template>
    </section>
  </div>
</template>
