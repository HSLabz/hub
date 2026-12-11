<script setup lang="ts">
import { Moon, Sun } from 'lucide-vue-next';

const { isDark, toggleTheme } = useTheme();

const themeAriaLabel = computed<string>(() =>
  isDark.value ? 'Passer en mode clair' : 'Passer en mode sombre',
);
</script>

<template>
  <div class="relative min-h-screen flex flex-col bg-bg track-grid-bg">
    <div
      class="pointer-events-none fixed inset-x-0 top-0 h-1 bg-primary"
      aria-hidden="true"
    />

    <div class="flex justify-end p-4 sm:p-6">
      <AppButton
        variant="outline"
        size="md"
        icon-only
        :aria-label="themeAriaLabel"
        @click="toggleTheme"
      >
        <Sun v-if="isDark" class="w-4 h-4 text-warning" aria-hidden="true" />
        <Moon v-else class="w-4 h-4 text-text-muted" aria-hidden="true" />
      </AppButton>
    </div>

    <main class="flex-1 flex items-center justify-center px-4 pb-12">
      <div class="w-full max-w-md">
        <slot />
      </div>
    </main>
  </div>
</template>
