<script setup>
import ServiceOverviewSection from '../../components/ServiceOverviewSection.vue'
import { SITE_CONTENT_SHELL } from '../../constants/siteLayout.js'
import { casesHubItems } from '../../data/casesRegistry.js'

import CaseFlywheel from '../../components/cases/CaseFlywheel.vue'

const openSourceComponents = [
  { name: 'Vue 3', license: 'MIT', href: 'https://github.com/vuejs/core', usage: '页面与交互' },
  { name: 'Vue Router 4', license: 'MIT', href: 'https://github.com/vuejs/router', usage: '路由与导航' },
  { name: 'Vite', license: 'MIT', href: 'https://github.com/vitejs/vite', usage: '构建与开发' },
  { name: 'Tailwind CSS', license: 'MIT', href: 'https://github.com/tailwindlabs/tailwindcss', usage: '视觉样式' },
  { name: 'VueUse', license: 'MIT', href: 'https://github.com/vueuse/vueuse', usage: '组合式工具' },
  { name: 'Supabase JS', license: 'MIT', href: 'https://github.com/supabase/supabase-js', usage: '数据与鉴权' }
]
</script>

<template>
  <div class="min-h-screen bg-gradient-to-b from-indigo-50/60 via-white to-slate-50 text-gray-900">
    <AppNav />

    <main :class="[SITE_CONTENT_SHELL, 'pb-16 pt-10 md:pt-14']">
      <CaseFlywheel />

      <section id="hot-cases" class="mt-12 scroll-mt-24">
        <h2 class="text-2xl font-bold">合作案例与交付样张</h2>
        <p class="mt-2 text-sm leading-6 text-slate-600">推文案例展示实际交付过程。其他服务可查看交付样张或渠道说明，样张中的数字仅供演示。</p>
        <div class="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <article v-for="item in casesHubItems" :key="item.slug"
            class="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-lg">
            <router-link :to="item.path" class="block">
              <div class="overflow-hidden">
                <img :src="'/cases/' + item.slug + '.webp'" alt="" loading="lazy" width="620" height="410"
                  class="aspect-[16/9] w-full object-cover object-[center_35%] motion-safe:transition-transform motion-safe:duration-500 group-hover:scale-105" />
              </div>
              <div class="flex items-center justify-between gap-2 px-5 pt-5">
                <h3 class="text-lg font-bold">{{ item.title }}</h3>
                <span class="rounded-full px-2.5 py-1 text-xs font-medium"
                  :class="item.isMock ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-50 text-emerald-700'">
                  {{ item.badge }}
                </span>
              </div>
            </router-link>
            <p class="px-5 pb-4 pt-2 text-sm leading-6 text-slate-600">{{ item.blurb }}</p>
            <div class="mx-5 mt-auto flex justify-between border-t border-slate-100 py-4 text-sm font-medium">
              <router-link :to="item.path" class="text-indigo-700 hover:underline">
                {{ item.slug === 'enterprise-cloud' ? '了解渠道' : item.isMock ? '查看样张' : '查看案例' }} →
              </router-link>
              <router-link :to="item.servicePath" class="text-slate-600 hover:text-indigo-700">专项介绍</router-link>
            </div>
          </article>
        </div>
      </section>

      <section id="service-intro" class="mt-14 scroll-mt-24">
        <div class="mb-5 max-w-2xl">
          <h2 class="text-2xl font-bold tracking-tight text-gray-900">合作介绍</h2>
          <p class="mt-2 text-sm leading-6 text-gray-600">
            先看案例，再按目标选合作方式。报价与交付口径都在这里。
          </p>
        </div>
        <ServiceOverviewSection section-id="cases-overview" />
      </section>

      <section id="open-source" class="mt-8 scroll-mt-24 rounded-2xl border border-slate-200 bg-white/80 p-5">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 class="text-lg font-bold text-gray-900">开源组件引用</h2>
            <p class="mt-1 text-sm leading-6 text-gray-600">
              本页基于以下开源组件构建，按各自许可证使用并保留出处链接。
            </p>
          </div>
        </div>
        <ul class="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <li v-for="item in openSourceComponents" :key="item.name">
            <a
              :href="item.href"
              target="_blank"
              rel="noopener noreferrer"
              class="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 text-sm transition-colors hover:border-indigo-200 hover:bg-indigo-50/50"
            >
              <span class="min-w-0">
                <span class="block truncate font-medium text-gray-900">{{ item.name }}</span>
                <span class="mt-0.5 block text-[11px] text-slate-500">{{ item.usage }}</span>
              </span>
              <span class="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600">{{ item.license }} ↗</span>
            </a>
          </li>
        </ul>
      </section>
    </main>
  </div>
</template>
