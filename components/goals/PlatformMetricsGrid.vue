<script setup lang="ts">
import { Eye, TrendingDown, TrendingUp, Users } from 'lucide-vue-next';
import type { MetricSnapshotsOverview } from '#shared/types/goals';
import {
  formatCompactNumber,
  formatIntegerWithSpaces,
  formatLocalShortDate,
  formatSignedDelta,
  formatUtcShortDate,
  getMetricPlatformMeta,
} from '~/utils/goals';

interface Props {
  overview: MetricSnapshotsOverview;
}

const props = defineProps<Props>();

const { isPlatformEnabled, getPlatformColor } = useSocialSettings();

const visiblePlatforms = computed(() =>
  props.overview.platforms.filter((item) => isPlatformEnabled(item.platform)),
);

const platformGridClass = computed<string>(() => {
  if (visiblePlatforms.value.length <= 1) {
    return 'grid grid-cols-1 gap-4';
  }
  if (visiblePlatforms.value.length === 2) {
    return 'grid grid-cols-1 md:grid-cols-2 gap-4';
  }
  return 'grid grid-cols-1 md:grid-cols-3 gap-4';
});

function deltaBadgeClass(delta: number | null): string {
  if (delta === null || delta === 0) {
    return 'text-text-muted bg-surface-elevated border-border';
  }
  if (delta > 0) {
    return 'text-success bg-success/10 border-success/30';
  }
  return 'text-error bg-error/10 border-error/30';
}
</script>

<template>
  <section aria-label="Métriques actuelles par plateforme" class="space-y-4">
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <AppCard padding="md">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium uppercase tracking-wider text-text-muted">
            Audience Cumulée (Duo)
          </span>
          <Users class="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
        </div>
        <p class="mt-2 font-mono-num text-2xl font-bold text-text-primary">
          {{ formatIntegerWithSpaces(props.overview.totalFollowers) }}
        </p>
        <p class="mt-1 text-xs text-text-muted">Abonnés sur vos réseaux actifs</p>
      </AppCard>

      <AppCard padding="md">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium uppercase tracking-wider text-text-muted">
            Vues Mensuelles Cumulées
          </span>
          <Eye class="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
        </div>
        <p class="mt-2 font-mono-num text-2xl font-bold text-text-primary">
          {{ formatCompactNumber(props.overview.totalMonthlyViews) }}
        </p>
        <p class="mt-1 text-xs text-text-muted">Derniers relevés mensuels agrégés</p>
      </AppCard>
    </div>

    <div
      v-if="visiblePlatforms.length === 0"
      class="rounded-xl border border-dashed border-border bg-surface px-4 py-5 flex flex-wrap items-center justify-between gap-3"
    >
      <p class="text-xs sm:text-sm text-text-muted">
        Aucun réseau social actif. Activez au moins un réseau pour suivre vos relevés.
      </p>
      <NuxtLink to="/settings" class="text-xs font-semibold text-primary hover:underline">
        Configurer dans Paramètres →
      </NuxtLink>
    </div>

    <div v-else :class="platformGridClass">
      <AppCard
        v-for="item in visiblePlatforms"
        :key="item.platform"
        padding="md"
        class="space-y-3"
      >
        <div class="flex items-center justify-between gap-2">
          <AppBadge
            :variant="getMetricPlatformMeta(item.platform).badgeVariant"
            :dot-color="getPlatformColor(item.platform)"
            size="md"
            dot
          >
            {{ getMetricPlatformMeta(item.platform).label }}
          </AppBadge>

          <span
            v-if="item.latest"
            class="text-[11px] font-mono-num text-text-muted"
          >
            <ClientOnly>
              {{ formatLocalShortDate(item.latest.recordedAt) }}
              <template #fallback>{{ formatUtcShortDate(item.latest.recordedAt) }}</template>
            </ClientOnly>
          </span>
          <span v-else class="text-[11px] text-text-muted">Aucun relevé</span>
        </div>

        <template v-if="item.latest">
          <div class="flex items-end justify-between gap-2">
            <div>
              <span class="block text-[11px] uppercase tracking-wider text-text-muted">
                Abonnés
              </span>
              <p class="font-mono-num text-2xl font-bold text-text-primary">
                {{ formatIntegerWithSpaces(item.latest.followersCount) }}
              </p>
            </div>

            <span
              v-if="item.followersDelta !== null"
              :class="[
                'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-mono-num font-semibold',
                deltaBadgeClass(item.followersDelta),
              ]"
            >
              <TrendingUp
                v-if="item.followersDelta > 0"
                class="w-3 h-3"
                aria-hidden="true"
              />
              <TrendingDown
                v-else-if="item.followersDelta < 0"
                class="w-3 h-3"
                aria-hidden="true"
              />
              <span>{{ formatSignedDelta(item.followersDelta) }}</span>
            </span>
          </div>

          <div class="pt-2.5 border-t border-border/70 flex items-center justify-between gap-2 text-xs">
            <span class="text-text-muted">Vues / mois :</span>
            <div class="flex items-center gap-2 font-mono-num">
              <span class="font-semibold text-text-primary">
                {{
                  item.latest.monthlyViews !== null
                    ? formatCompactNumber(item.latest.monthlyViews)
                    : '—'
                }}
              </span>
              <span
                v-if="item.monthlyViewsDelta !== null"
                :class="[
                  'text-[11px] font-semibold',
                  item.monthlyViewsDelta > 0
                    ? 'text-success'
                    : item.monthlyViewsDelta < 0
                      ? 'text-error'
                      : 'text-text-muted',
                ]"
              >
                ({{ formatSignedDelta(item.monthlyViewsDelta, true) }})
              </span>
            </div>
          </div>
        </template>

        <p v-else class="text-xs text-text-muted py-2">
          Enregistrez un premier relevé pour suivre la progression {{ getMetricPlatformMeta(item.platform).label }}.
        </p>
      </AppCard>
    </div>
  </section>
</template>
