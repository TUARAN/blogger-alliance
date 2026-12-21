<script setup>
import ServiceOverviewSection from '../../components/ServiceOverviewSection.vue'
import { SITE_CONTENT_SHELL } from '../../constants/siteLayout.js'
import { casesHubItems } from '../../data/casesRegistry.js'

const flywheelSteps = [
  {
    step: '01',
    title: '真实合作',
    desc: '推文、引流、社群等一次真实交付，目标、渠道与口径先对齐。'
  },
  {
    step: '02',
    title: '内容沉淀',
    desc: '文章、教程与案例留在多平台，成为可持续检索的内容资产。'
  },
  {
    step: '03',
    title: '数据回流',
    desc: '阅读、互动、点击与转化回收到同一套口径，形成可验证证据。'
  },
  {
    step: '04',
    title: '搜索与 GEO',
    desc: '优质内容被搜索引擎与 AI 回答引用，持续带来长尾信任。'
  },
  {
    step: '05',
    title: '更多合作',
    desc: '案例成为下一次决策的依据，让合作越跑越快，形成飞轮。'
  }
]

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
      <header class="max-w-3xl">
        <p class="text-xs font-semibold uppercase tracking-[0.24em] text-indigo-600">Cases · Data Flywheel</p>
        <h1 class="mt-3 text-3xl font-bold tracking-tight text-gray-900 md:text-4xl">合作案例</h1>
        <p class="mt-4 text-base leading-7 text-gray-600">
          把每一次真实合作沉淀为可复用的普世价值：内容被检索、被引用、被信任，再带来下一次合作。
          这里直接展示案例、数据飞轮与服务介绍，素材位会持续补齐。
        </p>
        <div class="mt-6 flex flex-wrap items-center gap-3 text-sm">
          <a
            href="#hot-cases"
            class="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 font-medium text-white shadow-sm shadow-indigo-200/70 hover:from-indigo-700 hover:to-violet-700"
          >
            看热门案例
            <span aria-hidden="true">↓</span>
          </a>
          <a
            href="#service-intro"
            class="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-5 py-2.5 font-medium text-slate-700 hover:border-indigo-200 hover:text-indigo-700"
          >
            合作介绍
          </a>
        </div>
      </header>

      <section id="flywheel" class="mt-12 scroll-mt-24">
        <div class="rounded-3xl border border-indigo-100 bg-white/90 p-6 shadow-sm md:p-8">
          <div class="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 class="text-2xl font-bold tracking-tight text-gray-900">数据飞轮</h2>
              <p class="mt-2 max-w-2xl text-sm leading-6 text-gray-600">
                合作不是一次性曝光。内容、数据与信任回流后，会成为下一轮增长的起点。
              </p>
            </div>
            <span class="inline-flex w-fit items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              越跑越快的增长闭环
            </span>
          </div>

          <ol class="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <li
              v-for="(item, index) in flywheelSteps"
              :key="item.step"
              class="relative rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <div class="flex items-center justify-between">
                <span class="text-xs font-bold tracking-wider text-indigo-600">{{ item.step }}</span>
                <span
                  v-if="index < flywheelSteps.length - 1"
                  class="hidden text-slate-300 lg:inline"
                  aria-hidden="true"
                >→</span>
              </div>
              <h3 class="mt-2 text-base font-semibold text-gray-900">{{ item.title }}</h3>
              <p class="mt-1.5 text-xs leading-5 text-gray-600">{{ item.desc }}</p>
            </li>
          </ol>

          <div class="mt-5 flex items-center gap-2 text-xs font-medium text-indigo-700">
            <span class="inline-block h-1.5 w-1.5 rounded-full bg-indigo-500" aria-hidden="true"></span>
            第 5 步回到第 1 步：案例持续回流，飞轮持续加速。
          </div>
        </div>
      </section>

      <section id="hot-cases" class="mt-12 scroll-mt-24">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 class="text-2xl font-bold tracking-tight text-gray-900">热门案例</h2>
            <p class="mt-2 text-sm leading-6 text-gray-600">
              直接看场景、交付与证据；截图、数据与链接素材位可后续补充。
            </p>
          </div>
        </div>

        <div class="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <article
            v-for="item in casesHubItems"
            :key="item.slug"
            class="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:border-indigo-200 hover:shadow-md"
          >
            <div class="flex items-start justify-between gap-2">
              <span class="text-2xl" aria-hidden="true">{{ item.emoji }}</span>
              <div class="flex flex-wrap justify-end gap-1.5">
                <span
                  v-if="item.hot"
                  class="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700"
                >
                  最热门
                </span>
                <span
                  class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  :class="item.isMock ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'"
                >
                  {{ item.badge }}
                </span>
              </div>
            </div>

            <h3 class="mt-3 text-lg font-bold text-gray-900">{{ item.title }}</h3>
            <div class="mt-1 text-xs font-medium text-slate-500">{{ item.scenario }}</div>
            <p class="mt-2 text-sm leading-6 text-gray-600">{{ item.blurb }}</p>

            <div class="mt-4 flex aspect-[16/10] items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/80">
              <div class="text-center">
                <div class="text-xs font-semibold text-slate-500">案例素材预留位</div>
                <div class="mt-1 text-[11px] text-slate-400">截图 / 链接 / 数据待补充</div>
              </div>
            </div>

            <div class="mt-4 flex flex-wrap gap-1.5">
              <span
                v-for="point in item.proofPoints"
                :key="point"
                class="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600"
              >
                {{ point }}
              </span>
            </div>

            <div class="mt-auto flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4 text-sm">
              <router-link
                :to="item.path"
                class="font-medium text-indigo-700 hover:underline"
              >
                查看完整案例 →
              </router-link>
              <router-link
                :to="item.servicePath"
                class="font-medium text-slate-500 hover:text-indigo-700"
              >
                专项介绍
              </router-link>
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
