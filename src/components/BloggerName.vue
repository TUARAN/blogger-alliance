<script setup>
import { computed } from 'vue'
import { getBloggerAccountNote } from '../data/bloggerInfo.js'

const props = defineProps({ blogger: { type: Object, required: true } })
const note = computed(() => getBloggerAccountNote(props.blogger))
</script>

<template>
  <span class="break-words">{{ blogger.name }}<span
    v-if="note"
    class="inline-block text-xs font-normal text-slate-500"
  >{{ note }}</span></span>
</template>
