<script setup lang="ts">
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

interface Props {
  title?: string;
  subtitle?: string;
  padding?: CardPadding;
  elevated?: boolean;
  interactive?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  title: undefined,
  subtitle: undefined,
  padding: 'md',
  elevated: false,
  interactive: false,
});

const paddingClasses: Record<CardPadding, string> = {
  none: 'p-0',
  sm: 'p-3.5 sm:p-4',
  md: 'p-3.5 sm:p-5',
  lg: 'p-4 sm:p-6',
};

const slots = useSlots();
const hasHeader = computed<boolean>(
  () => Boolean(props.title || props.subtitle || slots.header || slots['header-actions']),
);
</script>

<template>
  <section
    :class="[
      'min-w-0 overflow-hidden rounded-xl border border-border transition-colors duration-150',
      elevated ? 'bg-surface-elevated' : 'bg-surface',
      interactive ? 'hover:border-primary/45' : '',
    ]"
  >
    <div
      v-if="hasHeader"
      class="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2.5 sm:gap-4 px-3.5 py-3 sm:px-5 sm:py-4 border-b border-border"
    >
      <slot name="header">
        <div class="min-w-0">
          <h2 v-if="title" class="text-base font-semibold text-text-primary truncate">
            {{ title }}
          </h2>
          <p v-if="subtitle" class="mt-0.5 text-sm text-text-muted">
            {{ subtitle }}
          </p>
        </div>
      </slot>
      <div v-if="$slots['header-actions']" class="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
        <slot name="header-actions" />
      </div>
    </div>

    <div :class="paddingClasses[padding]">
      <slot />
    </div>

    <div
      v-if="$slots.footer"
      class="px-3.5 py-3 sm:px-5 sm:py-3.5 border-t border-border bg-surface-elevated/40 rounded-b-xl"
    >
      <slot name="footer" />
    </div>
  </section>
</template>
