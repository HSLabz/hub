<script setup lang="ts">
import { Plus, TrendingUp } from 'lucide-vue-next';
import {
  type MetricPlatform,
  type MetricSnapshotsOverview,
} from '#shared/types/goals';
import {
  buildGrowthChartModel,
  formatCompactNumber,
  formatIntegerWithSpaces,
  formatLocalShortDate,
  formatUtcShortDate,
  getMetricPlatformMeta,
  METRIC_PLATFORM_OPTIONS,
  type GrowthChartMetric,
  type GrowthChartModel,
  type GrowthChartPoint,
} from '~/utils/goals';

interface Props {
  overview: MetricSnapshotsOverview;
}

const props = defineProps<Props>();

interface Emits {
  (e: 'add-snapshot'): void;
}

const emit = defineEmits<Emits>();

const { enabledPlatforms, isPlatformEnabled, colorByPlatform, getPlatformColor } =
  useSocialSettings();

const selectedMetric = ref<GrowthChartMetric>('followers');
const visiblePlatforms = ref<MetricPlatform[]>([...enabledPlatforms.value]);
const activePoint = ref<GrowthChartPoint | null>(null);

watch(
  enabledPlatforms,
  (enabled) => {
    visiblePlatforms.value = [...enabled];
    activePoint.value = null;
  },
  { immediate: true },
);

const availablePlatformOptions = computed(() =>
  METRIC_PLATFORM_OPTIONS.filter((opt) => isPlatformEnabled(opt.value)),
);

const effectiveVisiblePlatforms = computed<MetricPlatform[]>(() =>
  visiblePlatforms.value.filter((platform) => isPlatformEnabled(platform)),
);

const chartModel = computed<GrowthChartModel>(() =>
  buildGrowthChartModel(props.overview.platforms, {
    metric: selectedMetric.value,
    visiblePlatforms: effectiveVisiblePlatforms.value,
    colorByPlatform: colorByPlatform.value,
  }),
);

const chartAriaLabel = computed<string>(() => {
  const metricLabel =
    selectedMetric.value === 'followers' ? 'abonnés' : 'vues mensuelles';
  const platformsLabel = effectiveVisiblePlatforms.value
    .map((platform) => getMetricPlatformMeta(platform).label)
    .join(', ');
  return `Courbe d’évolution des ${metricLabel} (${platformsLabel || 'aucune plateforme sélectionnée'}) sur ${chartModel.value.totalPointsCount} relevé(s).`;
});

function togglePlatform(platform: MetricPlatform): void {
  activePoint.value = null;
  if (visiblePlatforms.value.includes(platform)) {
    visiblePlatforms.value = visiblePlatforms.value.filter((item) => item !== platform);
    return;
  }
  visiblePlatforms.value = [...visiblePlatforms.value, platform];
}

function showAllPlatforms(): void {
  activePoint.value = null;
  visiblePlatforms.value = [...enabledPlatforms.value];
}

function getPointAriaLabel(point: GrowthChartPoint): string {
  const platformLabel = getMetricPlatformMeta(point.platform).label;
  const metricLabel =
    selectedMetric.value === 'followers' ? 'abonnés' : 'vues mensuelles';
  return `${platformLabel}, ${point.dateLabel} : ${formatIntegerWithSpaces(point.value)} ${metricLabel}`;
}
</script>

<template>
  <AppCard padding="md">
    <template #header>
      <div class="flex flex-col items-stretch sm:flex-row sm:items-center sm:justify-between gap-3 w-full">
        <div class="min-w-0">
          <h2 class="text-base font-semibold text-text-primary">
            Courbe de croissance
          </h2>
          <p class="mt-0.5 text-sm text-text-muted">
            Évolution chronologique des relevés de vos réseaux actifs.
          </p>
        </div>

        <div
          role="group"
          aria-label="Métrique affichée sur la courbe"
          class="inline-flex self-start sm:self-auto items-center p-1 rounded-lg border border-border bg-surface-elevated shrink-0"
        >
          <button
            type="button"
            :aria-pressed="selectedMetric === 'followers'"
            :class="[
              'min-h-[36px] sm:min-h-[34px] px-3 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              selectedMetric === 'followers'
                ? 'bg-primary text-white'
                : 'text-text-muted hover:text-text-primary',
            ]"
            @click="
              selectedMetric = 'followers';
              activePoint = null;
            "
          >
            Abonnés
          </button>
          <button
            type="button"
            :aria-pressed="selectedMetric === 'views'"
            :class="[
              'min-h-[36px] sm:min-h-[34px] px-3 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              selectedMetric === 'views'
                ? 'bg-primary text-white'
                : 'text-text-muted hover:text-text-primary',
            ]"
            @click="
              selectedMetric = 'views';
              activePoint = null;
            "
          >
            Vues / mois
          </button>
        </div>
      </div>
    </template>

    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Plateformes visibles sur la courbe">
          <button
            v-for="opt in availablePlatformOptions"
            :key="opt.value"
            type="button"
            :aria-pressed="effectiveVisiblePlatforms.includes(opt.value)"
            :class="[
              'inline-flex items-center gap-2 min-h-[34px] px-3 rounded-full border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              effectiveVisiblePlatforms.includes(opt.value)
                ? 'border-border bg-surface-elevated text-text-primary'
                : 'border-border/50 bg-transparent text-text-muted opacity-55 hover:opacity-85',
            ]"
            @click="togglePlatform(opt.value)"
          >
            <span
              class="w-2.5 h-2.5 rounded-full shrink-0"
              :style="{ backgroundColor: getPlatformColor(opt.value) }"
              aria-hidden="true"
            />
            <span>{{ opt.label }}</span>
          </button>
        </div>

        <span class="text-xs font-mono-num text-text-muted">
          {{ chartModel.totalPointsCount }}
          {{ chartModel.totalPointsCount > 1 ? 'points' : 'point' }}
        </span>
      </div>

      <div
        v-if="availablePlatformOptions.length === 0"
        class="rounded-xl border border-dashed border-border bg-surface-elevated/40 py-10 px-4 text-center space-y-3"
      >
        <p class="text-sm text-text-muted">
          Aucun réseau social actif pour tracer la courbe.
        </p>
        <AppButton variant="outline" size="sm" to="/settings">
          Configurer les réseaux
        </AppButton>
      </div>

      <div
        v-else-if="effectiveVisiblePlatforms.length === 0"
        class="rounded-xl border border-dashed border-border bg-surface-elevated/40 py-10 px-4 text-center space-y-3"
      >
        <p class="text-sm text-text-muted">
          Aucune plateforme sélectionnée dans la légende.
        </p>
        <AppButton variant="outline" size="sm" @click="showAllPlatforms">
          Afficher toutes les plateformes
        </AppButton>
      </div>

      <div
        v-else-if="!chartModel.hasData"
        class="rounded-xl border border-dashed border-border bg-surface-elevated/40 py-10 px-4 text-center space-y-3"
      >
        <TrendingUp class="w-7 h-7 text-text-muted mx-auto" aria-hidden="true" />
        <div class="space-y-1">
          <p class="text-sm font-semibold text-text-primary">
            {{
              selectedMetric === 'views'
                ? 'Aucune donnée de vues mensuelles enregistrée'
                : 'Aucun relevé disponible pour tracer la courbe'
            }}
          </p>
          <p class="text-xs text-text-muted">
            Ajoutez un relevé daté pour démarrer le suivi visuel sur Instagram, TikTok ou YouTube.
          </p>
        </div>
        <AppButton variant="primary" size="sm" @click="emit('add-snapshot')">
          <template #icon-left>
            <Plus class="w-4 h-4" aria-hidden="true" />
          </template>
          <span>Ajouter un relevé</span>
        </AppButton>
      </div>

      <template v-else>
        <div class="rounded-xl border border-border bg-surface-elevated/35 p-2 sm:p-4">
          <svg
            role="img"
            :aria-label="chartAriaLabel"
            :viewBox="`0 0 ${chartModel.width} ${chartModel.height}`"
            preserveAspectRatio="xMidYMid meet"
            class="w-full h-auto block select-none overflow-visible"
          >
            <g aria-hidden="true">
              <line
                v-for="tick in chartModel.yTicks"
                :key="`grid-${tick.value}`"
                :x1="chartModel.padding.left"
                :x2="chartModel.width - chartModel.padding.right"
                :y1="tick.y"
                :y2="tick.y"
                stroke="var(--border)"
                stroke-width="1"
                stroke-dasharray="4 4"
              />

              <text
                v-for="tick in chartModel.yTicks"
                :key="`ylabel-${tick.value}`"
                :x="chartModel.padding.left - 8"
                :y="tick.y + 4"
                text-anchor="end"
                fill="var(--text-muted)"
                font-size="13"
                class="text-[14px] sm:text-[11px]"
                font-family="JetBrains Mono, monospace"
              >
                {{ tick.label }}
              </text>

              <text
                v-for="(xLabel, idx) in chartModel.xLabels"
                :key="`xlabel-${idx}`"
                :x="xLabel.x"
                :y="chartModel.height - 8"
                :text-anchor="xLabel.anchor"
                fill="var(--text-muted)"
                font-size="13"
                class="text-[14px] sm:text-[11px]"
                font-family="JetBrains Mono, monospace"
              >
                {{ xLabel.label }}
              </text>
            </g>

            <line
              v-if="activePoint"
              :x1="activePoint.x"
              :x2="activePoint.x"
              :y1="chartModel.padding.top"
              :y2="chartModel.height - chartModel.padding.bottom"
              stroke="var(--text-muted)"
              stroke-opacity="0.45"
              stroke-width="1"
              stroke-dasharray="3 3"
              aria-hidden="true"
            />

            <g v-for="series in chartModel.series" :key="series.platform">
              <path
                v-if="series.points.length >= 2"
                :d="series.pathD"
                fill="none"
                :stroke="series.strokeColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />

              <g
                v-for="point in series.points"
                :key="point.id"
                tabindex="0"
                role="button"
                :aria-label="getPointAriaLabel(point)"
                class="cursor-pointer focus:outline-none"
                @click="activePoint = point"
                @keydown.enter.prevent="activePoint = point"
                @keydown.space.prevent="activePoint = point"
                @mouseenter="activePoint = point"
                @mouseleave="activePoint = null"
                @focus="activePoint = point"
                @blur="activePoint = null"
              >
                <circle
                  :cx="point.x"
                  :cy="point.y"
                  r="20"
                  fill="transparent"
                />
                <circle
                  v-if="activePoint?.id === point.id || series.points.length === 1"
                  :cx="point.x"
                  :cy="point.y"
                  r="9"
                  :fill="series.strokeColor"
                  fill-opacity="0.2"
                />
                <circle
                  :cx="point.x"
                  :cy="point.y"
                  :r="activePoint?.id === point.id ? 6 : 4.5"
                  :fill="series.strokeColor"
                  stroke="var(--surface)"
                  stroke-width="2"
                />
              </g>
            </g>
          </svg>
        </div>

        <div
          aria-live="polite"
          class="min-h-[44px] px-3.5 py-2.5 rounded-lg border border-border bg-surface-elevated/60 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <template v-if="activePoint">
            <div class="flex flex-wrap items-center gap-2.5">
              <AppBadge
                :variant="getMetricPlatformMeta(activePoint.platform).badgeVariant"
                :dot-color="getPlatformColor(activePoint.platform)"
                size="sm"
                dot
              >
                {{ getMetricPlatformMeta(activePoint.platform).label }}
              </AppBadge>
              <span class="font-mono-num text-text-muted">
                <ClientOnly>
                  {{ formatLocalShortDate(activePoint.recordedAt) }}
                  <template #fallback>{{ formatUtcShortDate(activePoint.recordedAt) }}</template>
                </ClientOnly>
              </span>
              <span class="font-mono-num font-bold text-text-primary">
                {{ formatIntegerWithSpaces(activePoint.followersCount) }} abonnés
              </span>
              <span
                v-if="activePoint.monthlyViews !== null"
                class="font-mono-num text-text-primary font-medium"
              >
                · {{ formatCompactNumber(activePoint.monthlyViews) }} vues/mois
              </span>
            </div>
            <span v-if="activePoint.notes" class="text-text-muted truncate max-w-full sm:max-w-xs">
              {{ activePoint.notes }}
            </span>
          </template>
          <span v-else class="text-text-muted">
            <span class="sm:hidden">Touchez un point pour voir le détail du relevé.</span>
            <span class="hidden sm:inline">Survolez, touchez ou naviguez au clavier (Tab) sur un point pour inspecter le détail du relevé.</span>
          </span>
        </div>
      </template>
    </div>
  </AppCard>
</template>
