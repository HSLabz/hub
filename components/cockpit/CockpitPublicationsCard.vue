<script setup lang="ts">
import { ArrowUpRight } from 'lucide-vue-next';
import type { CockpitPublicationStats } from '#shared/types/cockpit';

interface Props {
  stats: CockpitPublicationStats;
}

const props = defineProps<Props>();

const weeklyPercent = computed<number>(() => {
  const target = props.stats.weeklyTargetCount;
  if (!target || target <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((props.stats.publishedThisWeekCount / target) * 100));
});
</script>

<template>
  <section
    aria-label="Statistiques de publications"
    class="rounded-xl border border-border bg-surface p-5 flex flex-col justify-between gap-5 h-full"
  >
    <div class="flex items-center justify-between gap-3">
      <p class="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
        Publications
      </p>

      <NuxtLink
        to="/calendar"
        class="inline-flex items-center gap-1 text-xs font-semibold text-text-muted hover:text-primary transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span>Planning</span>
        <ArrowUpRight class="w-3.5 h-3.5" aria-hidden="true" />
      </NuxtLink>
    </div>

    <div class="flex items-baseline gap-3">
      <span class="font-mono-num text-4xl sm:text-5xl font-bold tracking-tight leading-none text-text-primary">
        {{ stats.publishedThisMonthCount }}
      </span>
      <span class="text-sm text-text-muted">ce mois-ci</span>
    </div>

    <div class="space-y-2.5 pt-3 border-t border-border">
      <div class="flex items-center justify-between gap-2 text-xs">
        <span class="text-text-muted">Cadence hebdomadaire</span>
        <span class="font-mono-num font-bold text-text-primary">
          <template v-if="stats.weeklyTargetCount !== null && stats.weeklyTargetCount > 0">
            {{ stats.publishedThisWeekCount }} / {{ stats.weeklyTargetCount }} cette semaine
          </template>
          <template v-else>
            {{ stats.publishedThisWeekCount }} cette semaine
          </template>
        </span>
      </div>

      <div
        v-if="stats.weeklyTargetCount !== null && stats.weeklyTargetCount > 0"
        class="h-2 rounded-full bg-surface-elevated overflow-hidden"
      >
        <div
          class="h-full rounded-full bg-primary transition-all duration-300"
          :style="{ width: `${weeklyPercent}%` }"
        />
      </div>

      <p v-else class="text-[11px] text-text-muted">
        Définissez un objectif hebdomadaire dans Objectifs.
      </p>
    </div>
  </section>
</template>
