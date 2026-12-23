<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { caseHighlights } from '../../data/caseHighlights.js'

const index = ref(0)
const item = computed(() => caseHighlights[index.value])
const maximum = computed(() => Math.max(...item.value.bars.map(([, value]) => value)))
const stages = ['内容共创', '多平台分发', '效果复盘', '优化下一轮']
const active = ref(3)
const current = computed(() => item.value.stages[active.value])
const playing = ref(false)
let timer

function selectCase(next) {
  index.value = next
  active.value = 3
}

function selectStage(next) {
  playing.value = false
  active.value = next
}

watch(playing, enabled => {
  clearInterval(timer)
  if (enabled) {
    timer = setInterval(() => selectCase((index.value + 1) % caseHighlights.length), 6000)
  }
})
onMounted(() => {
  playing.value = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
})
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <div class="mb-6 flex flex-wrap items-center justify-between gap-2" role="group" aria-label="合作案例轮播">
    <div class="flex flex-wrap gap-1 rounded-2xl bg-indigo-100/70 p-1">
      <button v-for="(entry, i) in caseHighlights" :key="entry.name" type="button"
        class="rounded-xl px-2 py-2 text-xs font-semibold sm:px-4 sm:text-sm"
        :class="index === i ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-indigo-700'"
        :aria-pressed="index === i" @click="playing = false; selectCase(i)">
        {{ entry.name }}
      </button>
    </div>
    <button type="button" class="ml-auto flex items-center gap-3 py-2 text-sm font-medium text-indigo-700" @click="playing = !playing">
      <span class="tabular-nums text-slate-500">{{ index + 1 }} / {{ caseHighlights.length }}</span>
      {{ playing ? 'Ⅱ 暂停轮播' : '▶ 继续轮播' }}
    </button>
  </div>
  <header :key="item.name" class="case-slide grid items-center gap-8 md:grid-cols-2">
    <div>
      <p class="text-sm font-semibold tracking-widest text-indigo-600">合作案例 · {{ item.name }}</p>
      <h1 class="mt-4 text-[clamp(1.375rem,6.5vw,2.25rem)] font-bold leading-tight tracking-tight md:text-[1.65rem] lg:text-4xl">
        {{ item.headline[0] }}<br />{{ item.headline[1] }}
        <span class="mt-2 block text-[clamp(2.5rem,12vw,3.75rem)] leading-none font-extrabold tracking-tight text-indigo-600 md:text-5xl lg:text-6xl">{{ item.result }}</span>
      </h1>
      <p class="mt-4 min-h-[72px] xs:min-h-12 text-sm leading-6 text-slate-600">{{ item.summary }}</p>
      <div class="mt-6 flex gap-3 text-sm font-semibold">
        <a href="#hot-cases" class="rounded-full bg-indigo-600 px-5 py-3 text-white hover:bg-indigo-700">查看合作案例 ↓</a>
        <a href="#service-intro" class="rounded-full border border-indigo-200 bg-white px-5 py-3 text-indigo-700 hover:bg-indigo-50">合作介绍</a>
      </div>
    </div>
    <figure class="rounded-3xl border border-indigo-100 bg-white p-5 shadow-lg shadow-indigo-100/50 sm:p-7">
      <figcaption class="flex items-center justify-between gap-1 text-sm font-semibold sm:text-base">
        {{ item.chart }}
        <span class="shrink-0 rounded-full bg-emerald-50 px-2 py-1 text-xs text-emerald-700">真实案例 · {{ item.platforms }} 个平台</span>
      </figcaption>
      <ol class="mt-5 grid grid-cols-3 gap-1 sm:gap-3 text-center">
        <li v-for="[label, value] in item.bars" :key="label" class="flex h-44 flex-col justify-end">
          <strong class="text-lg tabular-nums sm:text-xl" :class="value === maximum && 'text-indigo-600'">{{ value.toLocaleString('zh-CN') }}</strong>
          <div class="mx-auto mt-1 w-3/4 rounded-t-lg" :class="value === maximum ? 'bg-gradient-to-t from-indigo-600 to-violet-400' : 'bg-indigo-200'"
            :style="{ height: value / maximum * 115 + 'px' }"></div>
          <span class="border-t border-slate-200 pt-2 text-xs text-slate-600">{{ label }}</span>
        </li>
      </ol>
      <p class="mt-5 min-h-[80px] xs:min-h-[60px] text-xs leading-5 text-slate-500">{{ item.note }}</p>
    </figure>
  </header>

  <section id="flywheel" class="mt-12 scroll-mt-24">
    <h2 class="text-2xl font-bold">数据飞轮</h2>
    <p class="mt-2 text-sm leading-6 text-slate-600">{{ item.name }} · {{ item.question }}</p>
    <div class="mt-5 grid items-center gap-5 overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-indigo-900 to-violet-900 p-5 text-white md:grid-cols-[2fr_3fr] md:gap-10 md:p-8">
      <div class="relative mx-auto h-60 w-full max-w-80">
        <svg viewBox="0 0 240 240" class="absolute inset-0 mx-auto h-full" aria-hidden="true">
          <circle cx="120" cy="120" r="94" fill="none" stroke="#818cf8" stroke-width="2" />
          <path v-for="angle in [45,135,225,315]" :key="angle" :transform="'rotate(' + angle + ' 120 120)'" d="M115 19l10 7-10 7" fill="none" stroke="#c7d2fe" stroke-width="3"/>
        </svg>
        <div class="absolute inset-0 flex items-center justify-center text-4xl text-indigo-200" aria-hidden="true">⟳</div>
        <button v-for="(stage, index) in stages" :key="stage" type="button"
          class="absolute rounded-full border px-3 py-3 text-sm font-semibold transition-colors"
          :class="[
            ['top-1 left-1/2 -translate-x-1/2','right-0 top-1/2 -translate-y-1/2','bottom-1 left-1/2 -translate-x-1/2','left-0 top-1/2 -translate-y-1/2'][index],
            index === active ? 'border-white bg-white text-indigo-800' : 'border-indigo-400 bg-indigo-900 hover:bg-indigo-700'
          ]" :aria-pressed="active === index" @click="selectStage(index)">{{ stage }}</button>
      </div>
      <div>
        <div :aria-live="playing ? 'off' : 'polite'" aria-atomic="true">
          <p class="text-sm font-semibold text-indigo-200">0{{ active + 1 }} / 04　{{ stages[active] }}</p>
          <div class="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <strong class="text-4xl font-bold tracking-tight sm:text-5xl">{{ current[0] }}</strong>
            <span class="text-sm text-indigo-100">{{ current[1] }}</span>
          </div>
          <p class="mt-4 min-h-[6.5rem] text-sm leading-6 text-indigo-50 md:min-h-[5rem]">{{ current[2] }}</p>
        </div>
        <button type="button" class="py-2 text-sm font-semibold text-cyan-200 hover:text-white" @click="selectStage((active + 1) % stages.length)">
          {{ active === 3 ? '回到内容共创' : '下一步 · ' + stages[active + 1] }} →
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .case-slide { animation: reveal 300ms ease-out; }
  @keyframes reveal { from { opacity: 0.4; transform: translateY(4px); } }
}
</style>
