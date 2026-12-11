<script setup lang="ts">
import { RefreshCw } from 'lucide-vue-next';
import type { CockpitSummary } from '#shared/types/cockpit';
import type { MetricPlatform } from '#shared/types/goals';
import { normalizeApiError } from '~/utils/api-error';
import { formatCockpitWeekRange, getCockpitSyntheticLine } from '~/utils/cockpit';

useSeoMeta({
  title: 'Cockpit',
  description: 'Cockpit Track Lab pour piloter la production vidéo et la croissance du duo.',
});

type CockpitState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; data: CockpitSummary };

const cockpitApi = useCockpit();
const socialSettings = useSocialSettings();
const toast = useToast();

const isRetrying = ref<boolean>(false);
const isSnapshotModalOpen = ref<boolean>(false);
const snapshotDefaultPlatform = ref<MetricPlatform>('INSTAGRAM');

const {
  data: cockpitData,
  status: asyncStatus,
  error: asyncError,
  refresh,
} = await useAsyncData('cockpit-summary', () => cockpitApi.fetchCockpit(), { lazy: true });

watch(
  () => cockpitData.value?.socialNetworks,
  (networks) => {
    if (networks) {
      socialSettings.hydrateFromCockpit(networks);
    }
  },
  { immediate: true },
);

const viewState = computed<CockpitState>(() => {
  if (asyncStatus.value === 'pending' || asyncStatus.value === 'idle') {
    return { status: 'loading' };
  }

  if (asyncStatus.value === 'error' || asyncError.value || !cockpitData.value) {
    return {
      status: 'error',
      message: asyncError.value
        ? normalizeApiError(asyncError.value).message
        : 'Impossible de charger les données du cockpit.',
    };
  }

  return {
    status: 'success',
    data: cockpitData.value,
  };
});

async function handleRetry(): Promise<void> {
  if (isRetrying.value) {
    return;
  }

  isRetrying.value = true;
  try {
    await refresh();
    if (!asyncError.value) {
      toast.success('Données du cockpit actualisées.');
    }
  } finally {
    isRetrying.value = false;
  }
}

function openSnapshotModal(platform?: MetricPlatform): void {
  snapshotDefaultPlatform.value =
    platform ?? socialSettings.enabledPlatforms.value[0] ?? 'INSTAGRAM';
  isSnapshotModalOpen.value = true;
}

async function handleSnapshotSaved(): Promise<void> {
  await refresh();
}
</script>

<template>
  <div class="space-y-6">
    <header class="flex items-start justify-between gap-4">
      <div class="min-w-0 space-y-1">
        <div class="flex items-center gap-2.5 flex-wrap">
          <h1 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-text-primary uppercase">
            <template v-if="viewState.status === 'success'">
              SEMAINE {{ viewState.data.weekInfo.weekNumber }}
            </template>
            <template v-else>COCKPIT</template>
          </h1>
          <span
            v-if="viewState.status === 'success'"
            class="px-2.5 py-0.5 rounded-full bg-surface-elevated border border-border text-xs font-mono-num text-text-muted"
          >
            {{
              formatCockpitWeekRange(
                viewState.data.weekInfo.startIso,
                viewState.data.weekInfo.endIso,
              )
            }}
          </span>
        </div>

        <p class="text-xs sm:text-sm text-text-muted line-clamp-2 sm:truncate">
          <template v-if="viewState.status === 'success'">
            {{ getCockpitSyntheticLine(viewState.data) }}
          </template>
          <template v-else>
            Vue synthétique de la semaine Track Lab.
          </template>
        </p>
      </div>

      <AppButton
        variant="outline"
        size="sm"
        icon-only
        class="min-w-[40px] min-h-[40px] shrink-0"
        :loading="isRetrying"
        aria-label="Actualiser les données du cockpit"
        @click="handleRetry"
      >
        <RefreshCw v-if="!isRetrying" class="w-4 h-4" aria-hidden="true" />
      </AppButton>
    </header>

    <div v-if="viewState.status === 'loading'" class="space-y-6" aria-label="Chargement du cockpit">
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <AppSkeleton v-for="idx in 4" :key="idx" variant="card" height="120px" />
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div class="lg:col-span-5 space-y-5">
          <AppSkeleton variant="card" height="260px" />
          <AppSkeleton variant="card" height="210px" />
        </div>
        <div class="lg:col-span-7">
          <AppSkeleton variant="card" height="490px" />
        </div>
      </div>
    </div>

    <AppErrorState
      v-else-if="viewState.status === 'error'"
      title="Impossible de charger le cockpit du duo"
      :message="viewState.message"
      :retrying="isRetrying"
      @retry="handleRetry"
    />

    <template v-else>
      <CockpitUpcomingGoalsRow :goals="viewState.data.upcomingMajorGoals" />

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div class="lg:col-span-5 min-w-0 flex flex-col gap-5">
          <CockpitFollowersCard
            :follower-goals="viewState.data.followerGoals"
            :latest-snapshots-by-platform="viewState.data.latestSnapshotsByPlatform"
            @add-snapshot="openSnapshotModal"
          />

          <CockpitPublicationsCard
            class="flex-1"
            :stats="viewState.data.publicationStats"
          />
        </div>

        <div class="lg:col-span-7 min-w-0">
          <CockpitNextUpCard
            :publication="viewState.data.nextPublication"
            :session="viewState.data.nextShootSession"
          />
        </div>
      </div>
    </template>

    <MetricSnapshotModal
      v-model="isSnapshotModalOpen"
      :default-platform="snapshotDefaultPlatform"
      @saved="handleSnapshotSaved"
    />
  </div>
</template>
