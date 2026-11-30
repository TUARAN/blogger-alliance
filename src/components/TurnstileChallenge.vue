<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  siteKey: {
    type: String,
    default: ''
  },
  action: {
    type: String,
    default: 'submit'
  },
  silent: {
    type: Boolean,
    default: true
  }
})

const emit = defineEmits(['token', 'error'])

const containerRef = ref(null)
const scriptReady = ref(false)
const loadFailed = ref(false)
let widgetId = null
let timeoutId = null
let scriptEl = null

function clearWidget() {
  if (widgetId != null && window.turnstile?.remove) {
    window.turnstile.remove(widgetId)
  }
  widgetId = null
}

function renderWidget() {
  if (!props.siteKey || !containerRef.value || widgetId != null) {
    return
  }
  if (typeof window.turnstile?.render !== 'function') {
    return
  }

  widgetId = window.turnstile.render(containerRef.value, {
    sitekey: props.siteKey,
    action: props.action,
    callback: (token) => {
      if (token) {
        emit('token', token)
      }
    },
    'error-callback': () => {
      emit('error', 'TURNSTILE_WIDGET_ERROR')
    },
    'expired-callback': () => {
      if (widgetId != null && typeof window.turnstile?.reset === 'function') {
        window.turnstile.reset(widgetId)
      }
      emit('token', '')
    }
  })
}

function onScriptReady() {
  scriptReady.value = true
}

function onScriptError() {
  loadFailed.value = true
  emit('error', 'TURNSTILE_SCRIPT_ERROR')
}

function mountScript() {
  if (!props.siteKey || scriptEl) {
    return
  }

  if (window.turnstile?.render) {
    scriptReady.value = true
    return
  }

  scriptEl = document.createElement('script')
  scriptEl.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
  scriptEl.async = true
  scriptEl.defer = true
  scriptEl.onload = onScriptReady
  scriptEl.onerror = onScriptError
  document.head.appendChild(scriptEl)
}

watch([scriptReady, loadFailed], () => {
  if (!scriptReady.value || loadFailed.value) {
    return
  }
  renderWidget()
  if (timeoutId) {
    clearTimeout(timeoutId)
  }
  timeoutId = window.setTimeout(() => {
    if (widgetId == null) {
      loadFailed.value = true
      emit('error', 'TURNSTILE_SCRIPT_TIMEOUT')
    }
  }, 15_000)
})

watch(
  () => props.siteKey,
  () => {
    clearWidget()
    loadFailed.value = false
    scriptReady.value = Boolean(window.turnstile?.render)
    mountScript()
  }
)

onMounted(() => {
  mountScript()
  if (window.turnstile?.render) {
    scriptReady.value = true
  }
})

onBeforeUnmount(() => {
  if (timeoutId) {
    clearTimeout(timeoutId)
  }
  clearWidget()
})
</script>

<template>
  <div v-if="siteKey" class="w-full">
    <p
      v-if="loadFailed && !silent"
      class="text-sm text-red-600"
      role="alert"
    >
      人机验证脚本未加载。请关闭广告拦截、允许 challenges.cloudflare.com，或换网络后刷新本页。
    </p>
    <div
      v-else
      ref="containerRef"
      class="min-h-[65px] w-full"
      role="region"
      aria-label="人机验证"
    />
  </div>
</template>