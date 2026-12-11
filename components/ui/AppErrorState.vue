<script setup lang="ts">
import { AlertTriangle, RefreshCw } from 'lucide-vue-next';

interface Props {
  title?: string;
  message?: string;
  retryLabel?: string;
  retrying?: boolean;
  showRetry?: boolean;
}

withDefaults(defineProps<Props>(), {
  title: 'Impossible de charger les données',
  message: 'Une erreur est survenue lors de la communication avec le serveur.',
  retryLabel: 'Réessayer',
  retrying: false,
  showRetry: true,
});

interface Emits {
  (e: 'retry'): void;
}

const emit = defineEmits<Emits>();
</script>

<template>
  <div
    role="alert"
    class="flex flex-col items-center justify-center text-center px-6 py-10 rounded-xl border border-error/30 bg-error/5"
  >
    <div
      class="flex items-center justify-center w-12 h-12 rounded-xl bg-error/15 border border-error/30 text-error mb-4"
    >
      <AlertTriangle class="w-6 h-6" aria-hidden="true" />
    </div>

    <h3 class="text-base font-semibold text-text-primary">
      {{ title }}
    </h3>

    <p class="mt-1.5 max-w-md text-sm text-text-muted">
      {{ message }}
    </p>

    <div v-if="showRetry" class="mt-5">
      <AppButton variant="outline" size="md" :loading="retrying" @click="emit('retry')">
        <template #icon-left>
          <RefreshCw class="w-4 h-4" aria-hidden="true" />
        </template>
        {{ retryLabel }}
      </AppButton>
    </div>
  </div>
</template>
