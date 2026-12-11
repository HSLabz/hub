<script setup lang="ts">
import { Loader2 } from 'lucide-vue-next';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface Props {
  variant?: ButtonVariant;
  size?: ButtonSize;
  type?: 'button' | 'submit' | 'reset';
  to?: string;
  loading?: boolean;
  disabled?: boolean;
  block?: boolean;
  iconOnly?: boolean;
  ariaLabel?: string;
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'primary',
  size: 'md',
  type: 'button',
  to: undefined,
  loading: false,
  disabled: false,
  block: false,
  iconOnly: false,
  ariaLabel: undefined,
});

const isDisabled = computed<boolean>(() => props.disabled || props.loading);

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-white hover:bg-primary-hover border border-transparent',
  secondary:
    'bg-surface-elevated text-text-primary border border-border hover:border-text-muted/50 hover:text-text-primary',
  outline:
    'bg-transparent text-text-primary border border-border hover:bg-surface-elevated',
  ghost:
    'bg-transparent text-text-muted border border-transparent hover:text-text-primary hover:bg-surface-elevated',
  danger:
    'bg-error/15 text-error border border-error/30 hover:bg-[#DC2626] hover:text-white',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] sm:min-h-[36px] px-3 text-xs gap-1.5',
  md: 'min-h-[44px] px-4 text-sm gap-2',
  lg: 'min-h-[48px] px-5 text-base gap-2.5',
};

const iconOnlySizeClasses: Record<ButtonSize, string> = {
  sm: 'w-10 h-10 sm:w-9 sm:h-9 p-0',
  md: 'w-11 h-11 p-0',
  lg: 'w-12 h-12 p-0',
};

const computedClasses = computed<string>(() => {
  const base =
    'inline-flex items-center justify-center font-medium rounded-lg transition-colors duration-150 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg';
  const sizeCls = props.iconOnly
    ? iconOnlySizeClasses[props.size]
    : sizeClasses[props.size];
  const widthCls = props.block ? 'w-full' : '';
  const disabledCls = isDisabled.value ? 'opacity-50 cursor-not-allowed pointer-events-none' : '';

  return [base, variantClasses[props.variant], sizeCls, widthCls, disabledCls]
    .filter(Boolean)
    .join(' ');
});
</script>

<template>
  <NuxtLink
    v-if="to && !isDisabled"
    :to="to"
    :aria-label="ariaLabel"
    :class="computedClasses"
  >
    <slot name="icon-left" />
    <slot />
    <slot name="icon-right" />
  </NuxtLink>

  <button
    v-else
    :type="type"
    :disabled="isDisabled"
    :aria-busy="loading ? 'true' : undefined"
    :aria-label="ariaLabel"
    :class="computedClasses"
  >
    <Loader2 v-if="loading" class="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
    <slot v-else name="icon-left" />
    <slot />
    <slot name="icon-right" />
  </button>
</template>
