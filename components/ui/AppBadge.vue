<script setup lang="ts">
export type BadgeVariant =
  | 'default'
  | 'primary'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'error'
  | 'info'
  | 'instagram'
  | 'tiktok'
  | 'youtube';

export type BadgeSize = 'sm' | 'md';

interface Props {
  variant?: BadgeVariant;
  size?: BadgeSize;
  dot?: boolean;
  dotColor?: string;
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'default',
  size: 'md',
  dot: false,
  dotColor: undefined,
});

const variantClasses: Record<BadgeVariant, string> = {
  default: 'bg-surface-elevated text-text-muted border-border',
  primary: 'bg-primary/10 text-primary border-primary/25',
  secondary: 'bg-surface-elevated text-text-muted border-border',
  success: 'bg-success/15 text-success border-success/30',
  warning: 'bg-warning/15 text-warning border-warning/30',
  error: 'bg-error/15 text-error border-error/30',
  info: 'bg-surface-elevated text-text-muted border-border',
  instagram: 'bg-surface-elevated text-text-primary border-border',
  tiktok: 'bg-surface-elevated text-text-primary border-border',
  youtube: 'bg-surface-elevated text-text-primary border-border',
};

const dotClasses: Record<BadgeVariant, string> = {
  default: 'bg-text-muted',
  primary: 'bg-primary',
  secondary: 'bg-text-muted',
  success: 'bg-success',
  warning: 'bg-warning',
  error: 'bg-error',
  info: 'bg-text-muted',
  instagram: 'bg-[#E1306C]',
  tiktok: 'bg-[#0891B2]',
  youtube: 'bg-[#DC2626]',
};

const sizeClasses: Record<BadgeSize, string> = {
  sm: 'px-2 py-0.5 text-[11px] gap-1',
  md: 'px-2.5 py-1 text-xs gap-1.5',
};
</script>

<template>
  <span
    :class="[
      'inline-flex items-center max-w-full min-w-0 font-medium rounded-full border leading-none whitespace-nowrap',
      variantClasses[props.variant],
      sizeClasses[props.size],
    ]"
  >
    <span
      v-if="dot"
      :class="['w-1.5 h-1.5 rounded-full shrink-0', dotColor ? '' : dotClasses[props.variant]]"
      :style="dotColor ? { backgroundColor: dotColor } : undefined"
      aria-hidden="true"
    />
    <slot />
  </span>
</template>
