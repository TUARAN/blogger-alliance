<script setup>
import { computed, onMounted, ref } from 'vue'
import { openDB } from 'idb'
import { bloggersData } from '../data/bloggerInfo.js'
import { decryptSettlementWithDevice, sealQuoteBook } from '../utils/settlementCrypto.js'
import { cents, money, quoteText, recordRound, summarize } from '../utils/quotes.js'

const props = defineProps({ device: { type: Object, required: true } })
const book = ref([])
const current = ref(null)
const form = ref({})
const message = ref('')
const busy = ref(false)
const ready = ref(false)
const paste = ref('')
const locked = computed(() => current.value?.action === '确认成交')
let db, revision
const row = () => ({ name: '', price: '', cost: '' })

let baseline
function switchTo(item, reuse = false, event) {
  if (JSON.stringify(form.value) !== baseline || paste.value) {
    if (!confirm('放弃尚未保存的本轮输入？')) {
      if (event) event.target.value = current.value?.id || ''
      return
    }
  }
  select(item, reuse)
}

function select(item, reuse = false) {
  const last = item?.rounds[0]
  current.value = reuse ? null : item
  form.value = {
    brand: item?.brand || '', scope: last?.scope || '每位博主在一个主平台发布一篇原创图文，多平台同步另行确认。',
    rows: last?.rows.map(r => ({ ...r })) || [row()], offer: '', deal: '', note: ''
  }
  baseline = JSON.stringify(form.value)
  paste.value = message.value = ''
}

onMounted(async () => {
  try {
    db = await openDB('alliance-quotes', 1, { upgrade: db => db.createObjectStore('books') })
    const saved = await db.get('books', props.device.userId)
    revision = saved?.revision
    if (saved) book.value = await decryptSettlementWithDevice(saved.envelope, props.device)
    select(book.value[0] || null)
    ready.value = true
  } catch { message.value = '本机报价无法读取，请检查浏览器存储和设备密钥。原记录未覆盖。' }
})

const summary = computed(() => {
  try { return summarize(form.value.rows) } catch (e) { return { error: e.message } }
})

function appendRows() {
  const rows = paste.value.trim().split(/\r?\n/).map(line => {
    const parts = line.trim().split(/[\t,， ]+/)
    return { name: parts[0], price: parts[1] || '', cost: parts[2] || '' }
  })
  const next = [...form.value.rows.filter(r => r.name || r.price !== '' || r.cost !== ''), ...rows]
  try {
    summarize(next)
    form.value.rows = next
    paste.value = message.value = ''
  } catch (e) { message.value = e.message }
}

async function save(action) {
  if (busy.value) return
  if ((form.value.offer && action !== '品牌还价') || (form.value.deal && action !== '确认成交')) {
    message.value = '每次只记录一个动作，请清空其他金额框或先保存对应记录。'
    return
  }
  let item
  try { item = recordRound(current.value, form.value, action) }
  catch (e) { message.value = e.message; return }
  if (action === '确认成交' && !confirm('确认按 ' + money(item.rounds[0].deal) + ' 成交并锁定记录？')) return
  busy.value = true
  try {
    const next = [item, ...book.value.filter(b => b.id !== item.id)]
    const envelope = await sealQuoteBook(next, props.device)
    const tx = db.transaction('books', 'readwrite')
    const key = props.device.userId
    if ((await tx.store.get(key))?.revision !== revision) {
      message.value = '其他窗口已更新报价，请保留当前输入并刷新后重试。'
      return
    }
    const version = crypto.randomUUID()
    await tx.store.put({ revision: version, envelope }, key)
    await tx.done
    revision = version
    book.value = next
    select(item)
    message.value = '已加密保存至本机。'
  } catch { message.value = '保存失败，请检查浏览器存储空间。' }
  finally { busy.value = false }
}

async function copy() {
  if (!form.value.brand.trim() || !form.value.scope.trim()) { message.value = '请先填写品牌及合作内容。'; return }
  try {
    await navigator.clipboard.writeText(quoteText(form.value))
    message.value = '已复制当前逐人报价，不含成本、还价、成交金额或备注。'
  } catch { message.value = '复制失败，请检查剪贴板权限。' }
}
</script>

<template>
  <section class="desk rounded-2xl border bg-white p-4 md:p-6 text-sm text-slate-800">
    <h2 class="text-lg font-bold">报价与议价</h2>
    <p class="my-2 text-slate-500">仅站长可见 · 记录加密保存在当前浏览器，清除站点数据将丢失。成交后仍需单独登记正式台账。</p>
    <fieldset v-if="ready" :disabled="busy" class="space-y-4 min-w-0">
      <div class="flex flex-wrap gap-2">
        <select aria-label="选择历史报价" class="max-w-full" :value="current?.id || ''" @change="switchTo(book.find(b => b.id === $event.target.value) || null, false, $event)">
          <option value="">新报价</option>
          <option v-for="b in book" :key="b.id" :value="b.id">{{ b.brand }} · {{ b.action }} · {{ new Date(b.rounds[0].date).toLocaleString() }}</option>
        </select>
        <button @click="switchTo(null)">新建报价</button>
        <button v-if="current" @click="switchTo(current, true)">复用为新方案</button>
      </div>
      <fieldset :disabled="locked" class="space-y-3 min-w-0">
        <label>品牌 / 项目<input v-model="form.brand" :readonly="!!current" placeholder="品牌及活动名称"></label>
        <label>合作内容<textarea v-model="form.scope" rows="2" /></label>
        <details v-if="!locked">
          <summary class="cursor-pointer text-indigo-700">从表格批量添加</summary>
          <textarea v-model="paste" aria-label="批量添加博主" placeholder="每行填写昵称、报价、可选成本，用制表符或空格隔开" />
          <button @click="appendRows">添加到名单</button>
        </details>
        <datalist id="quote-names"><option v-for="b in bloggersData" :key="b.id" :value="b.name">{{ b.followers }}</option></datalist>
        <div class="line text-xs text-slate-500"><span>博主</span><span>报价（元）</span><span>内部成本（元）</span></div>
        <div v-for="(r,i) in form.rows" :key="i" class="line">
          <input v-model="r.name" list="quote-names" :aria-label="'博主'+(i+1)">
          <input v-model="r.price" inputmode="decimal" :aria-label="'报价'+(i+1)">
          <input v-model="r.cost" inputmode="decimal" placeholder="待定" :aria-label="'成本'+(i+1)">
          <button v-if="!locked" :aria-label="'移除博主'+(i+1)" @click="form.rows.splice(i,1)">×</button>
        </div>
        <button v-if="!locked" @click="form.rows.push(row())">＋ 添加博主</button>
        <p class="rounded-xl bg-indigo-50 p-4 font-semibold text-indigo-900" aria-live="polite">
          <template v-if="summary.error">{{ summary.error }}</template>
          <template v-else>{{ form.rows.length }} 位 · 均价 {{ money(summary.average) }} · 总报价 {{ money(summary.total) }}
            <span v-if="summary.cost !== null"> · 报价毛利 {{ money(summary.total - summary.cost) }}</span>
            <span v-else> · 成本待补齐</span>
          </template>
        </p>
        <template v-if="!locked">
          <label>本轮备注（内部）<input v-model="form.note" placeholder="例如缩减平台、增加篇数或调整排期"></label>
          <div v-if="current" class="grid gap-3 sm:grid-cols-2">
            <label>品牌还价总额（元）<input v-model="form.offer" inputmode="decimal"></label>
            <label>最终成交总额（元）<input v-model="form.deal" inputmode="decimal"></label>
          </div>
        </template>
      </fieldset>
      <div v-if="!locked" class="flex flex-wrap gap-2">
        <button class="primary" @click="save('联盟报价')">保存本轮报价</button>
        <button v-if="current" @click="save('品牌还价')">记录品牌还价</button>
        <button v-if="current" @click="save('确认成交')">确认成交</button>
        <button :disabled="!!summary.error" @click="copy">复制对外报价</button>
      </div>
      <p role="status" class="text-indigo-700">{{ message }}</p>
      <template v-if="current">
        <h3 class="font-bold">议价记录 · 最近优先</h3>
        <details v-for="round in current.rounds" :key="round.date" class="border-t pt-3">
          <summary class="cursor-pointer">{{ round.action }} · {{ money(round.deal ?? round.offer ?? round.total) }}
            <span v-if="round.offer">（与报价相差 {{ money(Math.abs(round.total - round.offer)) }}）</span>
            <span class="text-xs text-slate-500">{{ new Date(round.date).toLocaleString() }}</span>
          </summary>
          <p class="my-2">{{ round.scope }} · 联盟报价 {{ money(round.total) }}</p>
          <p v-for="r in round.rows" :key="r.name">{{ r.name }} · {{ money(cents(r.price)) }} · 成本 {{ r.cost === '' ? '待定' : money(cents(r.cost)) }}</p>
          <p class="text-slate-500">{{ round.note }}</p>
        </details>
      </template>
    </fieldset>
    <p v-else role="status">{{ message || '正在读取本机报价…' }}</p>
  </section>
</template>

<style scoped>
.desk :is(input, select, textarea, button) { @apply rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm; }
.desk :is(input, textarea) { @apply block w-full min-w-0; }
.desk button { @apply font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50; }
.desk button.primary { @apply bg-indigo-600 text-white hover:bg-indigo-700; }
.line { display:grid; grid-template-columns:1.4fr 1fr 1fr 2rem; gap:.4rem; align-items:center }
</style>
