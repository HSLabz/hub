<script setup lang="ts">
import { X } from 'lucide-vue-next';

export type ModalSize = 'sm' | 'md' | 'lg';

interface Props {
  title?: string;
  description?: string;
  size?: ModalSize;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  persistent?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  title: undefined,
  description: undefined,
  size: 'md',
  closeOnBackdrop: true,
  closeOnEscape: true,
  persistent: false,
});

const open = defineModel<boolean>({ default: false });

interface Emits {
  (e: 'close'): void;
}

const emit = defineEmits<Emits>();
const titleId = useId();

const sizeClasses: Record<ModalSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

function closeModal(): void {
  if (props.persistent) {
    return;
  }
  open.value = false;
  emit('close');
}

function handleBackdropClick(): void {
  if (props.closeOnBackdrop) {
    closeModal();
  }
}

function handleKeydown(event: KeyboardEvent): void {
  if (!open.value || !props.closeOnEscape) {
    return;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    closeModal();
  }
}

function syncBodyScroll(isOpen: boolean): void {
  if (!import.meta.client) {
    return;
  }
  document.body.style.overflow = isOpen ? 'hidden' : '';
}

watch(
  open,
  (isOpen) => {
    if (!import.meta.client) {
      return;
    }
    syncBodyScroll(isOpen);
    if (isOpen) {
      window.addEventListener('keydown', handleKeydown);
    } else {
      window.removeEventListener('keydown', handleKeydown);
    }
  },
  { immediate: true },
);

onUnmounted(() => {
  if (!import.meta.client) {
    return;
  }
  window.removeEventListener('keydown', handleKeydown);
  document.body.style.overflow = '';
});
</script>

<template>
  <ClientOnly>
    <Teleport to="body">
      <Transition
        enter-active-class="transition duration-150 ease-out"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition duration-100 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <div
          v-if="open"
          class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="title ? titleId : undefined"
          @click.self="handleBackdropClick"
        >
          <div
            :class="[
              'w-full rounded-t-2xl sm:rounded-xl max-h-[92dvh] flex flex-col border border-border bg-surface text-text-primary overflow-hidden',
              sizeClasses[size],
            ]"
          >
            <div class="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0" aria-hidden="true">
              <span class="w-10 h-1 rounded-full bg-border" />
            </div>

            <div class="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5 sm:py-4 border-b border-border shrink-0">
              <slot name="header">
                <div class="min-w-0">
                  <h2 v-if="title" :id="titleId" class="text-base sm:text-lg font-semibold text-text-primary">
                    {{ title }}
                  </h2>
                  <p v-if="description" class="mt-1 text-xs sm:text-sm text-text-muted">
                    {{ description }}
                  </p>
                </div>
              </slot>
              <button
                type="button"
                aria-label="Fermer la fenêtre"
                :disabled="persistent"
                class="inline-flex items-center justify-center w-11 h-11 shrink-0 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
                @click="closeModal"
              >
                <X class="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div class="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
              <slot />
            </div>

            <div
              v-if="$slots.footer"
              class="flex flex-wrap items-center justify-end gap-2.5 px-4 py-3 sm:px-5 sm:py-3.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3.5 border-t border-border bg-surface-elevated/50 shrink-0"
            >
              <slot name="footer" />
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </ClientOnly>
</template>
