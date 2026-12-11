<script setup lang="ts">
import type { Component } from 'vue';
import { Inbox } from 'lucide-vue-next';

interface Props {
  title: string;
  description?: string;
  icon?: Component;
  actionLabel?: string;
}

withDefaults(defineProps<Props>(), {
  description: undefined,
  icon: undefined,
  actionLabel: undefined,
});

interface Emits {
  (e: 'action'): void;
}

const emit = defineEmits<Emits>();
</script>

<template>
  <div
    class="flex flex-col items-center justify-center text-center px-6 py-10 rounded-xl border border-dashed border-border bg-surface"
  >
    <div
      class="flex items-center justify-center w-12 h-12 rounded-xl bg-surface-elevated border border-border text-text-muted mb-4"
    >
      <slot name="icon">
        <component :is="icon ?? Inbox" class="w-6 h-6" aria-hidden="true" />
      </slot>
    </div>

    <h3 class="text-base font-semibold text-text-primary">
      {{ title }}
    </h3>

    <p v-if="description" class="mt-1.5 max-w-md text-sm text-text-muted">
      {{ description }}
    </p>

    <div v-if="$slots.default" class="mt-4">
      <slot />
    </div>

    <div v-if="actionLabel || $slots.action" class="mt-5">
      <slot name="action">
        <AppButton v-if="actionLabel" variant="primary" size="md" @click="emit('action')">
          {{ actionLabel }}
        </AppButton>
      </slot>
    </div>
  </div>
</template>
