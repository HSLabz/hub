<script setup lang="ts">
import type { Component } from 'vue';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-vue-next';
import type { ToastVariant } from '~/composables/useToast';

const { toasts, dismissToast } = useToast();

const variantStyles: Record<
  ToastVariant,
  { container: string; iconColor: string; icon: Component }
> = {
  success: {
    container: 'border-success/40 bg-surface',
    iconColor: 'text-success',
    icon: CheckCircle2,
  },
  error: {
    container: 'border-error/45 bg-surface',
    iconColor: 'text-error',
    icon: AlertCircle,
  },
  warning: {
    container: 'border-warning/45 bg-surface',
    iconColor: 'text-warning',
    icon: AlertTriangle,
  },
  info: {
    container: 'border-border bg-surface',
    iconColor: 'text-text-muted',
    icon: Info,
  },
};
</script>

<template>
  <div
    aria-live="polite"
    aria-label="Notifications"
    class="pointer-events-none fixed z-50 top-[calc(4rem+env(safe-area-inset-top))] sm:top-4 inset-x-3 sm:inset-x-4 md:top-auto md:left-auto md:bottom-5 md:right-5 md:w-96 flex flex-col gap-2.5"
  >
    <TransitionGroup
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 translate-y-2 md:translate-y-3"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-95"
    >
      <div
        v-for="toast in toasts"
        :key="toast.id"
        role="status"
        :class="[
          'pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border',
          variantStyles[toast.variant].container,
        ]"
      >
        <component
          :is="variantStyles[toast.variant].icon"
          :class="['w-5 h-5 shrink-0 mt-0.5', variantStyles[toast.variant].iconColor]"
          aria-hidden="true"
        />

        <div class="flex-1 min-w-0">
          <p v-if="toast.title" class="text-sm font-semibold text-text-primary">
            {{ toast.title }}
          </p>
          <p class="text-sm text-text-muted break-words">
            {{ toast.message }}
          </p>
        </div>

        <button
          type="button"
          aria-label="Fermer la notification"
          class="inline-flex items-center justify-center w-10 h-10 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          @click="dismissToast(toast.id)"
        >
          <X class="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
