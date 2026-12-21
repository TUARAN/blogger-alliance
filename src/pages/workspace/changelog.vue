<template>
  <div class="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50 to-blue-100">
    <AppNav />

    <section :class="[SITE_CONTENT_SHELL, 'py-10 sm:py-14']">
      <WorkspaceChangelog class="mt-0 sm:mt-0" />
    </section>
  </div>
</template>

<script setup>
import WorkspaceChangelog from '../../components/WorkspaceChangelog.vue'
import { SITE_CONTENT_SHELL } from '../../constants/siteLayout.js'
</script>
