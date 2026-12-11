<script setup lang="ts">
import { BarChart3, Loader2, Plus, RotateCcw, Target } from 'lucide-vue-next';
import type {
  Goal,
  GoalPlatform,
  GoalStatus,
  MetricPlatform,
  MetricSnapshot,
  MetricSnapshotsOverview,
} from '#shared/types/goals';
import { normalizeApiError } from '~/utils/api-error';
import { GOAL_PLATFORM_OPTIONS, GOAL_STATUS_OPTIONS } from '~/utils/goals';

useSeoMeta({
  title: 'Objectifs & Croissance',
  description: 'Suivez vos objectifs du duo, la cadence de publication et vos relevés multi-plateformes.',
});

type GoalsViewState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      goals: Goal[];
      overview: MetricSnapshotsOverview;
      snapshots: MetricSnapshot[];
    };

const goalsApi = useGoals();
const socialSettings = useSocialSettings();
const toast = useToast();

const goalStatusFilter = ref<GoalStatus | ''>('');
const goalPlatformFilter = ref<GoalPlatform | ''>('');
const snapshotPlatformFilter = ref<MetricPlatform | ''>('');

const isRetrying = ref<boolean>(false);
const deletingSnapshotIds = ref<string[]>([]);

const isGoalModalOpen = ref<boolean>(false);
const selectedGoal = ref<Goal | null>(null);
const isSnapshotModalOpen = ref<boolean>(false);

const {
  data: pageData,
  status: asyncStatus,
  error: asyncError,
  refresh,
} = await useAsyncData('goals-page-data', async () => {
  const [goalsRes, overview, snapshotsRes] = await Promise.all([
    goalsApi.fetchGoals({
      status: goalStatusFilter.value || undefined,
      platform: goalPlatformFilter.value || undefined,
      limit: 100,
    }),
    goalsApi.fetchSnapshotsOverview(),
    goalsApi.fetchSnapshots({
      platform: snapshotPlatformFilter.value || undefined,
      limit: 100,
    }),
    socialSettings.fetchSocialSettings(),
  ]);

  return {
    goals: goalsRes.data,
    overview,
    snapshots: snapshotsRes.data,
  };
}, { lazy: true });

watch([goalStatusFilter, goalPlatformFilter, snapshotPlatformFilter], () => {
  void refresh();
});

watch(
  () => socialSettings.enabledPlatforms.value,
  () => {
    if (
      goalPlatformFilter.value &&
      goalPlatformFilter.value !== 'GLOBAL' &&
      !socialSettings.isPlatformEnabled(goalPlatformFilter.value)
    ) {
      goalPlatformFilter.value = '';
    }
    if (
      snapshotPlatformFilter.value &&
      !socialSettings.isPlatformEnabled(snapshotPlatformFilter.value)
    ) {
      snapshotPlatformFilter.value = '';
    }
  },
  { immediate: true },
);

const availableGoalPlatformOptions = computed(() =>
  GOAL_PLATFORM_OPTIONS.filter(
    (opt) => opt.value === 'GLOBAL' || socialSettings.isPlatformEnabled(opt.value),
  ),
);

const visibleGoals = computed<Goal[]>(() => {
  if (viewState.value.status !== 'ready') {
    return [];
  }
  return viewState.value.goals.filter(
    (goal) => goal.platform === 'GLOBAL' || socialSettings.isPlatformEnabled(goal.platform),
  );
});

const visibleSnapshots = computed<MetricSnapshot[]>(() => {
  if (viewState.value.status !== 'ready') {
    return [];
  }
  return viewState.value.snapshots.filter((snap) =>
    socialSettings.isPlatformEnabled(snap.platform),
  );
});

const defaultSnapshotPlatform = computed<MetricPlatform>(
  () => snapshotPlatformFilter.value || socialSettings.enabledPlatforms.value[0] || 'INSTAGRAM',
);

const hasGoalFilters = computed<boolean>(() =>
  Boolean(goalStatusFilter.value || goalPlatformFilter.value),
);

const viewState = computed<GoalsViewState>(() => {
  if (!pageData.value) {
    if (asyncStatus.value === 'pending' || asyncStatus.value === 'idle') {
      return { status: 'loading' };
    }

    return {
      status: 'error',
      message: asyncError.value
        ? normalizeApiError(asyncError.value).message
        : 'Impossible de charger les objectifs et relevés.',
    };
  }

  return {
    status: 'ready',
    goals: pageData.value.goals,
    overview: pageData.value.overview,
    snapshots: pageData.value.snapshots,
  };
});

const isRefreshing = computed<boolean>(
  () => Boolean(pageData.value) && asyncStatus.value === 'pending',
);

const refreshError = computed<string | null>(() => {
  if (!pageData.value) {
    return null;
  }
  if (asyncStatus.value === 'error' || asyncError.value) {
    return asyncError.value
      ? normalizeApiError(asyncError.value).message
      : 'Impossible d’actualiser les objectifs et relevés.';
  }
  return null;
});

function resetGoalFilters(): void {
  goalStatusFilter.value = '';
  goalPlatformFilter.value = '';
}

function openCreateGoalModal(): void {
  selectedGoal.value = null;
  isGoalModalOpen.value = true;
}

function openEditGoalModal(goal: Goal): void {
  selectedGoal.value = goal;
  isGoalModalOpen.value = true;
}

function openSnapshotModal(): void {
  isSnapshotModalOpen.value = true;
}

async function handleRetry(): Promise<void> {
  if (isRetrying.value) {
    return;
  }
  isRetrying.value = true;
  try {
    await refresh();
  } finally {
    isRetrying.value = false;
  }
}

async function handleDeleteSnapshot(id: string): Promise<void> {
  if (deletingSnapshotIds.value.includes(id)) {
    return;
  }

  deletingSnapshotIds.value = [...deletingSnapshotIds.value, id];
  try {
    await goalsApi.deleteSnapshot(id);
    toast.success('Relevé supprimé.');
    await refresh();
  } catch (error: unknown) {
    toast.error(normalizeApiError(error).message);
  } finally {
    deletingSnapshotIds.value = deletingSnapshotIds.value.filter((item) => item !== id);
  }
}

async function handleDataChanged(): Promise<void> {
  await refresh();
}
</script>

<template>
  <div class="space-y-6">
    <section
      aria-label="Actions Objectifs et Relevés"
      class="rounded-xl border border-border bg-surface p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
    >
      <h1 class="font-display text-lg font-bold text-text-primary">
        Objectifs &amp; Croissance
      </h1>

      <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
        <AppButton variant="secondary" size="sm" class="flex-1 sm:flex-none min-h-[40px]" @click="openSnapshotModal">
          <template #icon-left>
            <BarChart3 class="w-4 h-4" aria-hidden="true" />
          </template>
          <span>+ Relevé</span>
        </AppButton>

        <AppButton variant="primary" size="sm" class="flex-1 sm:flex-none min-h-[40px]" @click="openCreateGoalModal">
          <template #icon-left>
            <Plus class="w-4 h-4" aria-hidden="true" />
          </template>
          <span>Nouvel objectif</span>
        </AppButton>
      </div>
    </section>

    <div
      v-if="viewState.status === 'loading'"
      class="space-y-5"
      aria-label="Chargement des objectifs et métriques"
    >
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <AppSkeleton variant="card" height="106px" />
        <AppSkeleton variant="card" height="106px" />
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <AppSkeleton v-for="idx in 3" :key="idx" variant="card" height="148px" />
      </div>
      <AppSkeleton variant="card" height="320px" />
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <AppSkeleton v-for="idx in 2" :key="idx" variant="card" height="160px" />
      </div>
    </div>

    <AppErrorState
      v-else-if="viewState.status === 'error'"
      title="Impossible de charger les objectifs et relevés"
      :message="viewState.message"
      :retrying="isRetrying"
      @retry="handleRetry"
    />

    <template v-else>
      <PlatformMetricsGrid :overview="viewState.overview" />

      <GrowthChartSvg
        :overview="viewState.overview"
        @add-snapshot="openSnapshotModal"
      />

      <AppErrorState
        v-if="refreshError"
        title="Impossible d’actualiser les données"
        :message="refreshError"
        :retrying="isRetrying"
        @retry="handleRetry"
      />

      <section aria-label="Liste des objectifs du duo" class="space-y-4">
        <div class="rounded-xl border border-border bg-surface p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div class="flex items-center gap-2">
            <Target class="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <h3 class="font-display text-base font-bold text-text-primary">
              Objectifs du Duo
            </h3>
            <span class="inline-flex items-center gap-1.5 text-xs font-mono-num text-text-muted">
              <Loader2
                v-if="isRefreshing"
                class="w-3.5 h-3.5 animate-spin text-primary shrink-0"
                aria-hidden="true"
              />
              <span>({{ visibleGoals.length }})</span>
            </span>
          </div>

          <div class="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
            <label for="goals-status-filter" class="sr-only">Filtrer par statut</label>
            <select
              id="goals-status-filter"
              v-model="goalStatusFilter"
              class="w-full sm:w-auto min-h-[42px] px-3 py-1.5 rounded-lg border border-border bg-surface-elevated text-base sm:text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="">Tous les statuts</option>
              <option v-for="opt in GOAL_STATUS_OPTIONS" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </option>
            </select>

            <label for="goals-platform-filter" class="sr-only">Filtrer par plateforme</label>
            <select
              id="goals-platform-filter"
              v-model="goalPlatformFilter"
              class="w-full sm:w-auto min-h-[42px] px-3 py-1.5 rounded-lg border border-border bg-surface-elevated text-base sm:text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="">Toutes les plateformes</option>
              <option v-for="opt in availableGoalPlatformOptions" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </option>
            </select>

            <AppButton
              v-if="hasGoalFilters"
              variant="ghost"
              size="sm"
              @click="resetGoalFilters"
            >
              <template #icon-left>
                <RotateCcw class="w-3.5 h-3.5" aria-hidden="true" />
              </template>
              <span>Réinitialiser</span>
            </AppButton>
          </div>
        </div>

        <AppEmptyState
          v-if="visibleGoals.length === 0"
          :title="hasGoalFilters ? 'Aucun objectif pour ces filtres' : 'Aucun objectif défini'"
          :description="
            hasGoalFilters
              ? 'Ajustez le statut ou la plateforme pour afficher vos objectifs.'
              : 'Fixez votre premier cap abonnés ou cadence de publication hebdomadaire.'
          "
          :action-label="hasGoalFilters ? 'Réinitialiser les filtres' : 'Créer un objectif'"
          @action="hasGoalFilters ? resetGoalFilters() : openCreateGoalModal()"
        />

        <div
          v-else
          :class="[
            'grid grid-cols-1 md:grid-cols-2 gap-4 transition-opacity duration-150',
            isRefreshing ? 'opacity-65' : '',
          ]"
          :aria-busy="isRefreshing ? 'true' : undefined"
        >
          <GoalCard
            v-for="goal in visibleGoals"
            :key="goal.id"
            :goal="goal"
            @edit="openEditGoalModal"
          />
        </div>
      </section>

      <MetricSnapshotHistory
        v-model:selected-platform="snapshotPlatformFilter"
        :snapshots="visibleSnapshots"
        :deleting-ids="deletingSnapshotIds"
        :refreshing="isRefreshing"
        @delete="handleDeleteSnapshot"
        @add="openSnapshotModal"
      />
    </template>

    <GoalModal
      v-model="isGoalModalOpen"
      :goal="selectedGoal"
      @saved="handleDataChanged"
      @deleted="handleDataChanged"
    />

    <MetricSnapshotModal
      v-model="isSnapshotModalOpen"
      :default-platform="defaultSnapshotPlatform"
      @saved="handleDataChanged"
    />
  </div>
</template>
