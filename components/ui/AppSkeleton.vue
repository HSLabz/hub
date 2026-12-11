<script setup lang="ts">
export type SkeletonVariant = 'text' | 'circle' | 'card' | 'rect';

interface Props {
  variant?: SkeletonVariant;
  width?: string;
  height?: string;
  lines?: number;
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'text',
  width: undefined,
  height: undefined,
  lines: 1,
});

const variantDefaultClasses: Record<SkeletonVariant, string> = {
  text: 'h-4 rounded-md',
  circle: 'w-10 h-10 rounded-full',
  card: 'h-32 w-full rounded-xl',
  rect: 'h-12 w-full rounded-lg',
};

const customStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {};
  if (props.width) {
    style.width = props.width;
  }
  if (props.height) {
    style.height = props.height;
  }
  return style;
});
</script>

<template>
  <div v-if="variant === 'text' && lines > 1" class="space-y-2.5" aria-hidden="true">
    <div
      v-for="lineIndex in lines"
      :key="lineIndex"
      :class="[
        'animate-pulse bg-surface-elevated border border-border/40',
        variantDefaultClasses.text,
        lineIndex === lines ? 'w-3/4' : 'w-full',
      ]"
      :style="customStyle"
    />
  </div>

  <div
    v-else
    aria-hidden="true"
    :class="[
      'animate-pulse bg-surface-elevated border border-border/40',
      variantDefaultClasses[variant],
    ]"
    :style="customStyle"
  />
</template>
