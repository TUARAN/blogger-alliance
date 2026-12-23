<script setup>
import { computed, ref } from 'vue'

// 2026-05-18 同批推文的三次公开阅读快照。只展示匿名汇总，避免将内部报告打包到前端。
const snapshots = [
  { day: 3, reads: 2633 },
  { day: 9, reads: 3178 },
  { day: 53, reads: 5456 }
]
const first = snapshots[0]
const latest = snapshots.at(-1)
const added = latest.reads - first.reads
const format = value => value.toLocaleString('zh-CN')
const stages = [
  {
    title: '内容共创', metric: '3 篇', label: '原创推文',
    detail: '围绕同一款产品，博主从不同使用场景切入。把产品能解决的问题写成读者可以跟着操作的教程。'
  },
  {
    title: '多平台分发', metric: '8 个', label: '发布平台',
    detail: '3 篇推文在掘金、CSDN、小红书等平台留下 15 个发布链接。逐条跟踪，才能看清哪些渠道持续带来阅读。'
  },
  {
    title: '跟踪阅读', metric: '+' + format(added), label: '第 3 天后新增阅读',
    detail: '第 9 天累计阅读达到 3,178 次，之后又增加了 2,278 次。如果只看发布后的第一周，就会漏掉这部分效果。'
  },
  {
    title: '优化下一轮', metric: '+1,330', label: 'SegmentFault 新增阅读',
    detail: '第 9 到第 53 天，近六成新增阅读来自 SegmentFault。下一轮可优先在这里测试进阶教程，再根据评论里的问题确定新选题。'
  }
]
const active = ref(3)
const current = computed(() => stages[active.value])
</script>

<template>
  <header class="grid items-center gap-8 md:grid-cols-2">
    <div>
      <p class="text-sm font-semibold tracking-widest text-indigo-600">合作案例 · 多平台推文</p>
      <h1 class="mt-4 text-[clamp(1.5rem,7.5vw,2.25rem)] font-bold leading-tight tracking-tight md:text-3xl lg:text-4xl">
        发布 53 天后，<br />阅读量是前 3 天的
        <span class="mt-2 block text-6xl font-extrabold tracking-tight text-indigo-600">{{ (latest.reads / first.reads).toFixed(2) }} 倍</span>
      </h1>
      <p class="mt-4 text-sm leading-6 text-slate-600">同一批 3 篇推文，超过一半的阅读发生在第 3 天之后。</p>
      <div class="mt-6 flex gap-3 text-sm font-semibold">
        <a href="#hot-cases" class="rounded-full bg-indigo-600 px-5 py-3 text-white hover:bg-indigo-700">查看合作案例 ↓</a>
        <a href="#service-intro" class="rounded-full border border-indigo-200 bg-white px-5 py-3 text-indigo-700 hover:bg-indigo-50">合作介绍</a>
      </div>
    </div>
    <figure class="rounded-3xl border border-indigo-100 bg-white p-5 shadow-lg shadow-indigo-100/50 sm:p-7">
      <figcaption class="flex items-center justify-between gap-2 font-semibold">
        累计阅读次数
        <span class="rounded-full bg-emerald-50 px-3 py-1 text-xs text-emerald-700">真实案例 · 8 个平台</span>
      </figcaption>
      <ol class="mt-5 grid grid-cols-3 gap-3 text-center">
        <li v-for="point in snapshots" :key="point.day" class="flex h-44 flex-col justify-end">
          <strong class="text-lg tabular-nums sm:text-xl" :class="point === latest && 'text-indigo-600'">{{ format(point.reads) }}</strong>
          <div class="mx-auto mt-1 w-3/4 rounded-t-lg" :class="point === latest ? 'bg-gradient-to-t from-indigo-600 to-violet-400' : 'bg-indigo-200'"
            :style="{ height: point.reads / latest.reads * 115 + 'px' }"></div>
          <span class="border-t border-slate-200 pt-2 text-xs text-slate-600">第 {{ point.day }} 天</span>
        </li>
      </ol>
      <p class="mt-5 text-xs leading-5 text-slate-500">2026.05.18 – 07.10 · 同批推文各平台可核实的阅读次数汇总，部分平台采用最近一次可确认的快照，未按读者去重。</p>
    </figure>
  </header>

  <section id="flywheel" class="mt-12 scroll-mt-24">
    <h2 class="text-2xl font-bold">数据飞轮</h2>
    <p class="mt-2 text-sm leading-6 text-slate-600">哪些平台还在带来新读者？用这一轮的阅读变化，决定下一轮在哪里发、写什么。</p>
    <div class="mt-5 grid items-center gap-5 overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-indigo-900 to-violet-900 p-5 text-white md:grid-cols-[2fr_3fr] md:gap-10 md:p-8">
      <div class="relative mx-auto h-60 w-full max-w-80">
        <svg viewBox="0 0 240 240" class="absolute inset-0 mx-auto h-full" aria-hidden="true">
          <circle cx="120" cy="120" r="94" fill="none" stroke="#818cf8" stroke-width="2" />
          <path v-for="angle in [45,135,225,315]" :key="angle" :transform="'rotate(' + angle + ' 120 120)'" d="M115 19l10 7-10 7" fill="none" stroke="#c7d2fe" stroke-width="3"/>
        </svg>
        <div class="absolute inset-0 flex items-center justify-center text-4xl text-indigo-200" aria-hidden="true">⟳</div>
        <button v-for="(stage, index) in stages" :key="stage.title" type="button"
          class="absolute rounded-full border px-3 py-3 text-sm font-semibold transition-colors"
          :class="[
            ['top-1 left-1/2 -translate-x-1/2','right-0 top-1/2 -translate-y-1/2','bottom-1 left-1/2 -translate-x-1/2','left-0 top-1/2 -translate-y-1/2'][index],
            index === active ? 'border-white bg-white text-indigo-800' : 'border-indigo-400 bg-indigo-900 hover:bg-indigo-700'
          ]" :aria-pressed="active === index" @click="active = index">{{ stage.title }}</button>
      </div>
      <div>
        <div aria-live="polite" aria-atomic="true">
          <p class="text-sm font-semibold text-indigo-200">0{{ active + 1 }} / 04　{{ current.title }}</p>
          <div class="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <strong class="text-4xl font-bold tracking-tight sm:text-5xl">{{ current.metric }}</strong>
            <span class="text-sm text-indigo-100">{{ current.label }}</span>
          </div>
          <p class="mt-4 min-h-[6.5rem] text-sm leading-6 text-indigo-50 md:min-h-[5rem]">{{ current.detail }}</p>
        </div>
        <button type="button" class="py-2 text-sm font-semibold text-cyan-200 hover:text-white" @click="active = (active + 1) % stages.length">
          {{ active === 3 ? '回到内容共创' : '下一步 · ' + stages[active + 1].title }} →
        </button>
      </div>
    </div>
  </section>
</template>
