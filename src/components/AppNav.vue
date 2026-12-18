<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { SITE_CONTENT_SHELL } from '../constants/siteLayout.js'

const navLinks = [
  { label: '合作案例', to: '/cases', matchPrefix: '/cases', highlight: true },
  { label: '联盟中心', to: '/workspace', matchPrefix: '/workspace' }
]

defineProps({
  logoTo: { type: String, default: '/' }
})

const route = useRoute()
const mobileMenuOpen = ref(false)

watch(() => route.fullPath, () => {
  mobileMenuOpen.value = false
})

function isLinkActive(item) {
  const current = route.path || '/'
  if (!item.matchPrefix) {
    return current === item.to
  }
  return current === item.matchPrefix || current.startsWith(`${item.matchPrefix}/`)
}

const activeLinkLabels = computed(() => {
  const map = {}
  for (const item of navLinks) {
    map[item.label] = isLinkActive(item)
  }
  return map
})
</script>

<template>
  <nav class="bg-white/85 backdrop-blur-md border-b border-slate-200/70 sticky top-0 z-40">
    <div :class="SITE_CONTENT_SHELL">
      <div class="flex justify-between items-center h-16 gap-4">
        <div class="flex items-center min-w-0">
          <router-link
            :to="logoTo"
            class="text-base sm:text-lg font-semibold text-slate-900 hover:text-indigo-700 transition-colors truncate tracking-tight"
          >
            <span class="mr-1.5" aria-hidden="true">🚀</span>开发者博主联盟
          </router-link>
        </div>

        <div class="flex min-w-0 items-center gap-4 ml-4 md:ml-8 lg:ml-10">
          <div class="hidden items-center gap-3 text-sm font-medium text-slate-600 md:flex">
            <router-link
              v-for="item in navLinks"
              :key="item.label"
              :to="item.to"
              :aria-current="activeLinkLabels[item.label] ? 'page' : undefined"
              class="relative inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              :class="item.highlight
                ? 'rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-white shadow-sm shadow-indigo-200/70 hover:from-indigo-700 hover:to-violet-700 hover:text-white'
                : 'px-2 py-2 hover:text-slate-900 after:absolute after:-bottom-0.5 after:left-0 after:h-px after:w-0 after:bg-slate-900 after:transition-all hover:after:w-full'"
            >
              <span>{{ item.label }}</span>
              <span
                v-if="item.highlight"
                class="text-[11px] font-semibold leading-none text-white/80"
                aria-hidden="true"
              >→</span>
            </router-link>
          </div>
          <slot name="links"></slot>
          <div class="hidden md:block">
            <AuthNavActions />
          </div>
          <button
            type="button"
            class="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 md:hidden"
            :aria-expanded="mobileMenuOpen"
            aria-controls="mobile-nav-panel"
            aria-label="打开导航菜单"
            @click="mobileMenuOpen = !mobileMenuOpen"
          >
            <svg v-if="!mobileMenuOpen" class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
              <path d="M4 7h16" />
              <path d="M4 12h16" />
              <path d="M4 17h16" />
            </svg>
            <svg v-else class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
              <path d="M6 6l12 12" />
              <path d="M18 6L6 18" />
            </svg>
          </button>
        </div>
      </div>

      <div
        v-if="mobileMenuOpen"
        id="mobile-nav-panel"
        class="border-t border-slate-200/70 py-2 md:hidden"
      >
        <router-link
          v-for="item in navLinks"
          :key="item.label"
          :to="item.to"
          :aria-current="activeLinkLabels[item.label] ? 'page' : undefined"
          class="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium transition-colors"
          :class="item.highlight
            ? 'my-1 justify-center bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-200/70'
            : 'text-slate-700 hover:bg-slate-50 hover:text-slate-950'"
        >
          <span>{{ item.label }}</span>
        </router-link>
        <div class="mt-2 border-t border-slate-200/70 pt-2 md:hidden">
          <AuthNavActions variant="mobile" />
        </div>
      </div>
    </div>
  </nav>

</template>
