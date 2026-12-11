<script setup lang="ts">
import { ArrowUpRight } from 'lucide-vue-next';
import type { Goal } from '#shared/types/goals';
import { getGoalAccentBarClass, getGoalAccentStyle } from '~/utils/cockpit';
import {
  formatCompactNumber,
  formatLocalShortDate,
  formatUtcShortDate,
  getGoalPlatformMeta,
} from '~/utils/goals';

interface Props {
  goals: readonly Goal[];
}

const props = defineProps<Props>();

const { colorByPlatform } = useSocialSettings();

const displayedGoals = computed<readonly Goal[]>(() => props.goals.slice(0, 4));
</script>

<template>
  <section aria-label="Gros objectifs à venir" class="space-y-3">
    <div class="flex items-center justify-between gap-3">
      <h2 class="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
        Gros objectifs à venir
      </h2>

      <NuxtLink
        to="/goals"
        class="inline-flex items-center gap-1 text-xs font-semibold text-text-muted hover:text-primary transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span>Tous les objectifs</span>
        <ArrowUpRight class="w-3.5 h-3.5" aria-hidden="true" />
      </NuxtLink>
    </div>

    <div
      v-if="displayedGoals.length === 0"
      class="rounded-xl border border-dashed border-border bg-surface px-4 py-5 flex flex-wrap items-center justify-between gap-3"
    >
      <p class="text-xs sm:text-sm text-text-muted">
        Aucun objectif actif défini pour le duo.
      </p>
      <NuxtLink
        to="/goals"
        class="text-xs font-semibold text-primary hover:underline"
      >
        Créer un objectif →
      </NuxtLink>
    </div>

    <div
      v-else
      class="flex overflow-x-auto snap-x snap-mandatory gap-2.5 pb-1 -mx-3 px-3 no-scrollbar sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-4"
    >
      <NuxtLink
        v-for="goal in displayedGoals"
        :key="goal.id"
        to="/goals"
        class="group w-[78vw] max-w-[260px] shrink-0 snap-start sm:w-auto sm:max-w-none rounded-xl border border-border bg-surface hover:border-primary/45 transition-colors overflow-hidden flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <div
          :class="['h-1.5 w-full', getGoalAccentBarClass(goal.platform, goal.progressPercent)]"
          :style="getGoalAccentStyle(goal.platform, goal.progressPercent, colorByPlatform)"
          aria-hidden="true"
        />

        <div class="p-4 flex-1 flex flex-col justify-between gap-3 min-w-0">
          <div class="space-y-1.5 min-w-0">
            <div class="flex items-center justify-between gap-2 text-[11px] text-text-muted">
              <span class="font-semibold uppercase tracking-wider shrink-0">
                {{ getGoalPlatformMeta(goal.platform).shortLabel }}
              </span>
              <span class="font-mono-num truncate">
                <template v-if="goal.deadline">
                  Fin :
                  <ClientOnly>
                    {{ formatLocalShortDate(goal.deadline) }}
                    <template #fallback>{{ formatUtcShortDate(goal.deadline) }}</template>
                  </ClientOnly>
                </template>
                <template v-else>Sans date de fin</template>
              </span>
            </div>

            <h3 class="font-display text-sm font-bold text-text-primary group-hover:text-primary transition-colors line-clamp-2 min-w-0 break-words">
              {{ goal.title }}
            </h3>
          </div>

          <div class="space-y-1.5">
            <div class="flex items-baseline justify-between gap-2 text-xs font-mono-num">
              <span class="font-semibold text-text-primary">
                {{ formatCompactNumber(goal.effectiveCurrentValue) }} /
                {{ formatCompactNumber(goal.targetValue) }}
              </span>
              <span class="text-text-muted font-bold">{{ goal.progressPercent }}%</span>
            </div>
            <div class="h-1.5 rounded-full bg-surface-elevated overflow-hidden">
              <div
                :class="[
                  'h-full rounded-full transition-all duration-300',
                  getGoalAccentBarClass(goal.platform, goal.progressPercent),
                ]"
                :style="{
                  width: `${Math.min(100, Math.max(0, goal.progressPercent))}%`,
                  ...getGoalAccentStyle(goal.platform, goal.progressPercent, colorByPlatform),
                }"
              />
            </div>
          </div>
        </div>
      </NuxtLink>
    </div>
  </section>
</template>
