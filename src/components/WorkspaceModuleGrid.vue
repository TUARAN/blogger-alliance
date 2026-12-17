<script setup>
import { WORKSPACE_CTA, WORKSPACE_SECTIONS } from '../data/workspaceRegistry.js'

defineProps({
  compact: { type: Boolean, default: false }
})

const VISIBILITY_META = {
  public: { label: '公开可见', className: 'bg-slate-100 text-slate-600' },
  internal: { label: '内部成员及以上', className: 'bg-sky-50 text-sky-700' },
  admin: { label: '仅管理员', className: 'bg-rose-50 text-rose-700' }
}

function moduleCta(module) {
  return module.external ? WORKSPACE_CTA.open : WORKSPACE_CTA.enter
}

function visibilityMeta(module) {
  return VISIBILITY_META[module.visibility] || VISIBILITY_META.public
}
</script>

<template>
  <div class="space-y-12">
    <section
      v-for="section in WORKSPACE_SECTIONS"
      :key="section.id"
      :aria-labelledby="`workspace-section-${section.id}`"
    >
      <div class="max-w-3xl">
        <h2
          :id="`workspace-section-${section.id}`"
          class="text-2xl font-bold tracking-tight text-gray-900"
        >
          {{ section.title }}
        </h2>
        <p class="mt-2 text-sm leading-6 text-gray-600">
          {{ section.description }}
        </p>
      </div>

      <div class="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        <template v-for="module in section.modules" :key="module.id">
          <a
            v-if="module.external"
            :href="module.href"
            target="_blank"
            rel="noopener noreferrer"
            class="group rounded-3xl border border-white/70 bg-white/90 shadow-lg transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl"
            :class="[module.theme.shadow, compact ? 'p-5' : 'p-6']"
          >
            <div class="flex items-start justify-between gap-3">
              <span
                class="inline-flex items-center justify-center rounded-2xl text-2xl"
                :class="[module.theme.icon, compact ? 'h-11 w-11' : 'h-12 w-12']"
              >
                {{ module.icon }}
              </span>
              <div class="flex flex-col items-end gap-1.5">
                <span
                  class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
                  :class="module.theme.tag"
                >
                  <span>{{ module.tag }}</span>
                </span>
                <span
                  class="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold"
                  :class="visibilityMeta(module).className"
                >
                  {{ visibilityMeta(module).label }}
                </span>
              </div>
            </div>

            <h3 class="mt-5 font-bold text-gray-900" :class="compact ? 'text-lg' : 'text-xl'">
              {{ module.title }}
            </h3>
            <p class="mt-2 text-sm leading-6 text-gray-600">{{ module.description }}</p>

            <div class="mt-6 inline-flex items-center gap-2 text-sm font-semibold" :class="module.theme.cta">
              <span>{{ moduleCta(module) }}</span>
              <span class="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5">↗</span>
            </div>
          </a>

          <router-link
            v-else
            :to="module.to"
            class="group rounded-3xl border border-white/70 bg-white/90 shadow-lg transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl"
            :class="[module.theme.shadow, compact ? 'p-5' : 'p-6']"
          >
            <div class="flex items-start justify-between gap-3">
              <span
                class="inline-flex items-center justify-center rounded-2xl text-2xl"
                :class="[module.theme.icon, compact ? 'h-11 w-11' : 'h-12 w-12']"
              >
                {{ module.icon }}
              </span>
              <div class="flex flex-col items-end gap-1.5">
                <span
                  class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
                  :class="module.theme.tag"
                >
                  <span>{{ module.tag }}</span>
                </span>
                <span
                  class="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold"
                  :class="visibilityMeta(module).className"
                >
                  {{ visibilityMeta(module).label }}
                </span>
              </div>
            </div>

            <h3 class="mt-5 font-bold text-gray-900" :class="compact ? 'text-lg' : 'text-xl'">
              {{ module.title }}
            </h3>
            <p class="mt-2 text-sm leading-6 text-gray-600">{{ module.description }}</p>

            <div class="mt-6 inline-flex items-center gap-2 text-sm font-semibold" :class="module.theme.cta">
              <span>{{ moduleCta(module) }}</span>
              <span class="transition-transform group-hover:translate-x-1">→</span>
            </div>
          </router-link>
        </template>
      </div>
    </section>
  </div>
</template>
