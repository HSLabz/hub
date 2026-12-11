<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next';
import type { NavIconKey } from '~/utils/navigation';

interface Props {
  title: string;
  subtitle: string;
  lotBadge: string;
  icon: NavIconKey;
  emptyTitle: string;
  emptyDescription: string;
  plannedFeatures: readonly string[];
}

defineProps<Props>();
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div class="flex items-start gap-3.5">
        <div
          class="flex items-center justify-center w-11 h-11 rounded-xl bg-primary/15 border border-primary/25 text-primary shrink-0"
        >
          <NavIcon :name="icon" class-name="w-5 h-5" />
        </div>
        <div>
          <div class="flex items-center gap-2.5 flex-wrap">
            <h2 class="font-display text-xl sm:text-2xl font-bold text-text-primary">
              {{ title }}
            </h2>
            <AppBadge variant="default" size="sm">
              {{ lotBadge }}
            </AppBadge>
          </div>
          <p class="mt-1 text-sm text-text-muted">
            {{ subtitle }}
          </p>
        </div>
      </div>

      <AppButton variant="outline" size="md" to="/">
        <template #icon-left>
          <ArrowLeft class="w-4 h-4" aria-hidden="true" />
        </template>
        Retour au Cockpit
      </AppButton>
    </div>

    <AppEmptyState :title="emptyTitle" :description="emptyDescription">
      <template #icon>
        <NavIcon :name="icon" class-name="w-6 h-6 text-primary" />
      </template>

      <div class="flex flex-wrap items-center justify-center gap-2 max-w-lg">
        <AppBadge v-for="feature in plannedFeatures" :key="feature" variant="default" size="sm">
          {{ feature }}
        </AppBadge>
      </div>

      <template #action>
        <AppButton variant="primary" size="md" to="/">
          Piloter depuis le Cockpit
        </AppButton>
      </template>
    </AppEmptyState>
  </div>
</template>
