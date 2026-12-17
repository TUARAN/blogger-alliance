<script setup>
import { onMounted, ref, shallowRef } from 'vue'
import AppNav from '../../components/AppNav.vue'
import AdminConsoleNav from '../../components/AdminConsoleNav.vue'
import { useAuth } from '../../composables/useAuth.js'
import {
  explainInternalDataError,
  fetchCommercialDeals,
  fetchOpsSupportSummaries
} from '../../utils/internalDataApi.js'
import { getSettlementDeviceKey } from '../../utils/settlementDeviceKey.js'
import { getActiveLedgerDevices } from '../../utils/ledgerDevices.js'
import { rewrapDealsSettlementForDevice } from '../../utils/settlementCrypto.js'

const { initAuth, user, getAccessToken } = useAuth()
const device = shallowRef(null)
const targets = ref([])
const targetKid = ref('')
const ready = ref(false)
const busy = ref(false)
const message = ref('')
const error = ref('')

async function prepare() {
  await initAuth()
  try {
    device.value = await getSettlementDeviceKey(user.value?.id)
    if (!device.value) {
      error.value = '当前浏览器没有可用的授权设备。'
      return
    }
    targets.value = getActiveLedgerDevices().filter((item) => item.kid !== device.value.kid)
    targetKid.value = targets.value[0]?.kid || ''
    if (!targets.value.length) error.value = '没有其他可授权的已登记设备。'
  } catch (err) {
    error.value = err?.message || '读取本机授权设备失败。'
  } finally {
    ready.value = true
  }
}

function downloadJsonFile(filename, payload) {
  const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

async function generateBundle() {
  if (busy.value) return
  message.value = ''
  error.value = ''
  if (!device.value) {
    error.value = '当前浏览器没有可用的授权设备。'
    return
  }
  const target = targets.value.find((item) => item.kid === targetKid.value)
  if (!target) {
    error.value = '请选择要授权的目标设备。'
    return
  }
  busy.value = true
  try {
    const token = await getAccessToken()
    if (!token) throw new Error('UNAUTHORIZED')
    const [deals, summaries] = await Promise.all([
      fetchCommercialDeals(token),
      fetchOpsSupportSummaries(token)
    ])
    const settlements = await rewrapDealsSettlementForDevice(deals || [], device.value, target)
    const summarySettlements = await rewrapDealsSettlementForDevice(summaries || [], device.value, target)
    const count = Object.keys(settlements).length + Object.keys(summarySettlements).length
    if (!count) {
      message.value = '当前没有需要追加授权的记录。'
      return
    }
    const bundle = {
      version: 1,
      targetDevice: {
        kid: target.kid,
        label: target.label,
        ...(target.userId ? { userId: target.userId } : {}),
        publicKeyJwk: target.publicKeyJwk,
        createdAt: target.createdAt || new Date().toISOString()
      },
      settlements,
      summarySettlements
    }
    downloadJsonFile(`settlement-rewrap-${target.kid.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`, bundle)
    message.value = `已生成授权包（${count} 条记录），请将下载的文件保存到项目所在电脑后应用。`
  } catch (err) {
    error.value = err?.message === 'SETTLEMENT_DEVICE_NOT_AUTHORIZED'
      ? '当前浏览器不是这些记录的授权设备，请在保存旧设备私钥的浏览器中操作。'
      : explainInternalDataError(err, 'read')
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  prepare()
})
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50 to-blue-100">
    <AppNav />

    <section class="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <AdminConsoleNav class="mb-8" />

      <div class="rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm md:p-6">
        <h1 class="text-2xl font-bold text-slate-900">设备授权</h1>
        <p class="mt-2 text-sm leading-6 text-slate-600">
          在仍保存旧设备私钥的浏览器中生成授权包，把现有记录追加授权给新的已登记设备。
        </p>

        <p v-if="!ready" class="mt-4 text-sm text-slate-500">正在读取本机授权设备...</p>
        <template v-else>
          <div class="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-6 text-slate-600">
            <p>当前浏览器设备：</p>
            <p class="mt-1 font-mono text-slate-800">{{ device?.kid || '未找到' }}</p>
            <p v-if="device?.label" class="mt-0.5">{{ device.label }}</p>
          </div>

          <label v-if="targets.length" class="mt-4 block text-xs font-medium text-slate-600">
            授权给目标设备
            <select v-model="targetKid" class="mt-1 block h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800">
              <option v-for="item in targets" :key="item.kid" :value="item.kid">
                {{ item.label || item.kid }} · {{ item.kid.slice(0, 18) }}…
              </option>
            </select>
          </label>

          <p v-if="message" class="mt-4 rounded-xl bg-emerald-50 px-3 py-2 text-xs leading-6 text-emerald-800">{{ message }}</p>
          <p v-if="error" class="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-xs leading-6 text-rose-800">{{ error }}</p>

          <div class="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              class="inline-flex h-10 items-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              :disabled="busy || !device || !targets.length"
              @click="generateBundle"
            >
              {{ busy ? '生成中...' : '生成授权包' }}
            </button>
            <router-link to="/admin/ledger" class="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              返回站长数据台账
            </router-link>
          </div>
        </template>
      </div>
    </section>
  </div>
</template>
