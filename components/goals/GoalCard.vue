<script setup lang="ts">
import { Calendar, CheckCircle2, Pencil } from 'lucide-vue-next';
import type { Goal } from '#shared/types/goals';
import { getGoalAccentStyle } from '~/utils/cockpit';
import {
  formatIntegerWithSpaces,
  formatLocalShortDate,
  formatUtcShortDate,
  getGoalMetricTypeMeta,
  getGoalPlatformMeta,
  getGoalStatusMeta,
  getGoalValueSourceMeta,
} from '~/utils/goals';

interface Props {
  goal: Goal;
}

const props = defineProps<Props>();

interface Emits {
  (e: 'edit', goal: Goal): void;
}

const emit = defineEmits<Emits>();

const { getPlatformColor, colorByPlatform } = useSocialSettings();

const platformMeta = computed(() => getGoalPlatformMeta(props.goal.platform));
const metricMeta = computed(() => getGoalMetricTypeMeta(props.goal.metricType));
const statusMeta = computed(() => getGoalStatusMeta(props.goal.status));
const sourceMeta = computed(() => getGoalValueSourceMeta(props.goal.valueSource));

const progressBarClass = computed<string>(() => {
  if (props.goal.status === 'COMPLETED' || props.goal.progressPercent >= 100) {
    return 'bg-success';
  }
  if (props.goal.status === 'PAUSED') {
    return 'bg-text-muted';
  }
  return 'bg-primary';
});

const progressBarStyle = computed<Record<string, string>>(() => {
  const width = `${Math.min(100, Math.max(0, props.goal.progressPercent))}%`;
  if (props.goal.status !== 'ACTIVE') {
    return { width };
  }
  return {
    width,
    ...getGoalAccentStyle(props.goal.platform, props.goal.progressPercent, colorByPlatform.value),
  };
});
</script>

<template>
  <AppCard interactive padding="md" class="flex flex-col justify-between h-full space-y-4">
    <div class="space-y-3">
      <div class="flex items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <AppBadge
            :variant="platformMeta.badgeVariant"
            :dot-color="goal.platform !== 'GLOBAL' ? getPlatformColor(goal.platform) : undefined"
            size="sm"
            dot
          >
            {{ platformMeta.label }}
          </AppBadge>
          <span class="text-xs font-medium text-text-muted">
            {{ metricMeta.shortLabel }}
          </span>
          <AppBadge
            v-if="goal.status !== 'ACTIVE'"
            :variant="statusMeta.badgeVariant"
            size="sm"
          >
            {{ statusMeta.label }}
          </AppBadge>
        </div>

        <AppButton
          variant="ghost"
          size="sm"
          icon-only
          :aria-label="`Modifier l’objectif ${goal.title}`"
          @click="emit('edit', goal)"
        >
          <Pencil class="w-4 h-4" aria-hidden="true" />
        </AppButton>
      </div>

      <h3 class="font-display text-base font-bold text-text-primary leading-snug min-w-0">
        <button
          type="button"
          class="text-left min-w-0 break-words hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          @click="emit('edit', goal)"
        >
          {{ goal.title }}
        </button>
      </h3>

      <div class="space-y-2 min-w-0">
        <div class="flex items-baseline justify-between gap-2 min-w-0">
          <p class="font-mono-num text-sm font-semibold text-text-primary min-w-0 break-words">
            {{ formatIntegerWithSpaces(goal.effectiveCurrentValue) }}
            <span class="text-text-muted font-normal">
              / {{ formatIntegerWithSpaces(goal.targetValue) }} {{ metricMeta.unitLabel }}
            </span>
          </p>
          <span class="font-mono-num text-sm font-bold text-text-primary shrink-0">
            {{ goal.progressPercent }}%
          </span>
        </div>

        <div class="h-2.5 rounded-full bg-surface-elevated overflow-hidden">
          <div
            :class="['h-full rounded-full transition-all duration-300', progressBarClass]"
            :style="progressBarStyle"
          />
        </div>
      </div>
    </div>

    <div class="pt-2.5 border-t border-border/70 flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
      <span>{{ sourceMeta.label }}</span>

      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span v-if="goal.deadline" class="inline-flex items-center gap-1 font-mono-num">
          <Calendar class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            Fin :
            <ClientOnly>
              {{ formatLocalShortDate(goal.deadline) }}
              <template #fallback>{{ formatUtcShortDate(goal.deadline) }}</template>
            </ClientOnly>
          </span>
        </span>
        <span v-else class="text-text-muted/80">Sans date de fin</span>

        <span
          v-if="goal.completedAt"
          class="inline-flex items-center gap-1 font-mono-num text-success font-medium"
        >
          <CheckCircle2 class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            Réalisé le
            <ClientOnly>
              {{ formatLocalShortDate(goal.completedAt) }}
              <template #fallback>{{ formatUtcShortDate(goal.completedAt) }}</template>
            </ClientOnly>
          </span>
        </span>
      </div>
    </div>
  </AppCard>
</template>
