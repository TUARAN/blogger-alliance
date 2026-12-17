<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const links = [
  { label: '数据台账', to: '/admin/ledger', match: '/admin/ledger' },
  { label: '商务报价', to: '/admin/quotes', match: '/admin/quotes' },
  { label: '用户管理', to: '/admin/users', match: '/admin/users' },
  { label: '云服务自推广', to: '/admin/cloud-promo', match: '/admin/cloud-promo' },
  { label: '设备授权', to: '/admin/devices', match: '/admin/devices' }
]

const route = useRoute()
const currentPath = computed(() => route.path || '')

function isActive(item) {
  return currentPath.value === item.match || currentPath.value.startsWith(`${item.match}/`)
}
</script>

<template>
  <nav class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-white p-2 shadow-sm" aria-label="站长后台导航">
    <div class="flex flex-wrap gap-1.5">
      <router-link
        v-for="item in links"
        :key="item.to"
        :to="item.to"
        class="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold transition-colors"
        :class="isActive(item) ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'"
      >
        {{ item.label }}
      </router-link>
    </div>
    <router-link
      to="/workspace"
      class="inline-flex min-h-10 items-center rounded-lg px-3 text-xs font-semibold text-slate-500 hover:bg-slate-50 hover:text-indigo-700"
    >
      ← 返回联盟中心
    </router-link>
  </nav>
</template>
