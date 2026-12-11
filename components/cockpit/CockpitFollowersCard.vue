<script setup lang="ts">
import { AlertTriangle, Plus } from 'lucide-vue-next';
import type { CockpitPlatformSnapshot } from '#shared/types/cockpit';
import type { Goal, GoalPlatform, MetricPlatform } from '#shared/types/goals';
import {
  getGoalAccentBarClass,
  getGoalAccentStyle,
  isSnapshotStale,
} from '~/utils/cockpit';
import { formatIntegerWithSpaces, getGoalPlatformMeta } from '~/utils/goals';

interface Props {
  followerGoals: readonly Goal[];
  latestSnapshotsByPlatform: Record<MetricPlatform, CockpitPlatformSnapshot | null>;
}

const props = defineProps<Props>();

interface Emits {
  (e: 'add-snapshot', platform: MetricPlatform): void;
}

const emit = defineEmits<Emits>();

const { enabledPlatforms, colorByPlatform, getPlatformColor } = useSocialSettings();

const referenceNowMs = useState<number>('sm_cockpit_now_ms', () => Date.now());

onMounted(() => {
  referenceNowMs.value = Date.now();
});

const visibleGoals = computed<readonly Goal[]>(() => props.followerGoals.slice(0, 3));

interface GoalSnapshotAlert {
  type: 'missing' | 'stale';
  label: string;
  title: string;
}

function getGoalAlert(platform: GoalPlatform): GoalSnapshotAlert | null {
  if (platform === 'GLOBAL') {
    if (enabledPlatforms.value.length === 0) {
      return null;
    }
    const anyMissing = enabledPlatforms.value.some(
      (item) => props.latestSnapshotsByPlatform[item] === null,
    );
    if (anyMissing) {
      return {
        type: 'missing',
        label: 'Aucun relevé',
        title: 'Au moins un réseau actif n’a aucun relevé',
      };
    }
    const anyStale = enabledPlatforms.value.some((item) => {
      const snap = props.latestSnapshotsByPlatform[item];
      return snap !== null && isSnapshotStale(snap.recordedAt, referenceNowMs.value);
    });
    if (anyStale) {
      return {
        type: 'stale',
        label: '> 7j',
        title: 'Au moins un relevé actif date de plus de 7 jours',
      };
    }
    return null;
  }

  const snapshot = props.latestSnapshotsByPlatform[platform];
  if (snapshot === null) {
    return {
      type: 'missing',
      label: 'Aucun relevé',
      title: 'Aucun relevé enregistré pour ce réseau',
    };
  }
  if (isSnapshotStale(snapshot.recordedAt, referenceNowMs.value)) {
    return {
      type: 'stale',
      label: '> 7j',
      title: 'Relevé datant de plus de 7 jours',
    };
  }
  return null;
}

const defaultSnapshotPlatform = computed<MetricPlatform>(() => {
  const missingOrStale = enabledPlatforms.value.find((platform) => {
    const snap = props.latestSnapshotsByPlatform[platform];
    return snap === null || isSnapshotStale(snap.recordedAt, referenceNowMs.value);
  });
  return missingOrStale ?? enabledPlatforms.value[0] ?? 'INSTAGRAM';
});
</script>

<template>
  <section
    aria-label="Course aux followers"
    class="rounded-xl border border-border bg-surface p-5 space-y-4"
  >
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <p class="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
          Course aux followers
        </p>
        <h2 class="mt-0.5 font-display text-lg font-bold text-text-primary">
          Croissance du duo
        </h2>
      </div>

      <AppButton
        variant="primary"
        size="sm"
        class="shrink-0"
        :disabled="enabledPlatforms.length === 0"
        @click="emit('add-snapshot', defaultSnapshotPlatform)"
      >
        <template #icon-left>
          <Plus class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </template>
        <span>Saisir un relevé</span>
      </AppButton>
    </div>

    <div v-if="visibleGoals.length > 0" class="space-y-3">
      <div
        v-for="goal in visibleGoals"
        :key="goal.id"
        class="rounded-lg border border-border bg-surface-elevated px-3.5 py-2.5 space-y-2"
      >
        <div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          <div class="flex items-center gap-2 min-w-0 max-w-full">
            <AppBadge
              :variant="getGoalPlatformMeta(goal.platform).badgeVariant"
              :dot-color="goal.platform !== 'GLOBAL' ? getPlatformColor(goal.platform) : undefined"
              size="sm"
              dot
              class="shrink-0"
            >
              {{ getGoalPlatformMeta(goal.platform).shortLabel }}
            </AppBadge>
            <span class="text-xs sm:text-sm font-semibold text-text-primary min-w-0 break-words">
              {{ goal.title }}
            </span>
          </div>

          <div class="flex items-center gap-2 shrink-0 ml-auto">
            <span
              v-if="getGoalAlert(goal.platform)"
              :title="getGoalAlert(goal.platform)?.title"
              class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-warning/15 text-warning text-[10px] font-bold leading-none whitespace-nowrap"
            >
              <AlertTriangle class="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{{ getGoalAlert(goal.platform)?.label }}</span>
            </span>

            <span class="font-mono-num text-xs font-bold text-text-primary">
              {{ goal.progressPercent }}%
            </span>
          </div>
        </div>

        <div class="h-1.5 rounded-full bg-surface border border-border/60 overflow-hidden">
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

        <p class="font-mono-num text-[11px] text-text-muted">
          {{ formatIntegerWithSpaces(goal.effectiveCurrentValue) }} /
          {{ formatIntegerWithSpaces(goal.targetValue) }} abonnés
        </p>
      </div>
    </div>

    <div
      v-else-if="enabledPlatforms.length === 0"
      class="rounded-lg border border-dashed border-border bg-surface-elevated px-3.5 py-3 flex items-center justify-between gap-3"
    >
      <p class="text-xs text-text-muted">Aucun réseau social actif.</p>
      <NuxtLink
        to="/settings"
        class="text-xs font-semibold text-primary hover:underline shrink-0"
      >
        Paramètres
      </NuxtLink>
    </div>

    <div
      v-else
      class="rounded-lg border border-dashed border-border bg-surface-elevated px-3.5 py-3 flex items-center justify-between gap-3"
    >
      <p class="text-xs text-text-muted">Aucun objectif abonnés actif.</p>
      <NuxtLink
        to="/goals"
        class="text-xs font-semibold text-primary hover:underline shrink-0"
      >
        Configurer
      </NuxtLink>
    </div>
  </section>
</template>
