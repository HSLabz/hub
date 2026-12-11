<script setup lang="ts">
import { NAV_ITEMS, isNavItemActive } from '~/utils/navigation';

const route = useRoute();
</script>

<template>
  <nav
    aria-label="Navigation mobile"
    class="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur-md border-t border-border pb-[env(safe-area-inset-bottom)]"
  >
    <div class="grid grid-cols-6 gap-0.5 px-1 py-1">
      <NuxtLink
        v-for="item in NAV_ITEMS"
        :key="item.id"
        :to="item.to"
        :aria-label="item.label"
        :aria-current="isNavItemActive(route.path, item.to) ? 'page' : undefined"
        :class="[
          'relative flex flex-col items-center justify-center gap-1 min-h-[54px] px-0.5 py-1.5 rounded-lg text-[10.5px] tracking-tight font-semibold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
          isNavItemActive(route.path, item.to)
            ? 'text-primary bg-primary/10'
            : 'text-text-muted hover:text-text-primary hover:bg-surface-elevated',
        ]"
      >
        <span
          v-if="isNavItemActive(route.path, item.to)"
          class="absolute top-0 left-3 right-3 h-0.5 rounded-b-full bg-primary"
          aria-hidden="true"
        />
        <NavIcon :name="item.icon" class-name="w-4 h-4 shrink-0" />
        <span class="truncate max-w-full leading-tight">{{ item.shortLabel }}</span>
      </NuxtLink>
    </div>
  </nav>
</template>
