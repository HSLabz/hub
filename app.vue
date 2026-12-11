<script setup lang="ts">
const { isDark } = useTheme();

useHead({
  htmlAttrs: {
    lang: 'fr',
    class: computed(() => (isDark.value ? 'dark' : undefined)),
  },
  titleTemplate: (title) => (title ? `${title} — The Social Manager` : 'The Social Manager'),
});
</script>

<template>
  <div
    class="min-h-screen bg-bg text-text-primary antialiased selection:bg-primary/25 selection:text-text-primary"
  >
    <NuxtLoadingIndicator color="#D9261C" :height="3" />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <AppToastContainer />
  </div>
</template>
