<script setup lang="ts">
import { Plus, RotateCcw } from 'lucide-vue-next';
import type { ShootSession, ShootSessionStatus } from '#shared/types/rushes';
import { normalizeApiError } from '~/utils/api-error';
import { SHOOT_SESSION_STATUS_OPTIONS } from '~/utils/rushes';

useSeoMeta({
  title: 'Tournages & Rushs',
  description: 'Sessions de tournage piste et studio, shot lists tactiles et check-list matériel.',
});

type SessionsViewState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'empty' }
  | { status: 'success'; sessions: ShootSession[]; total: number };

const rushes = useRushes();

const statusFilter = ref<ShootSessionStatus | ''>('');
const isRetrying = ref<boolean>(false);

const isModalOpen = ref<boolean>(false);
const selectedSession = ref<ShootSession | null>(null);

const {
  data: sessionsResponse,
  status: asyncStatus,
  error: asyncError,
  refresh,
} = await useAsyncData('rushes-sessions-list', () =>
  rushes.fetchSessions({
    status: statusFilter.value || undefined,
    limit: 50,
  }),
  { lazy: true },
);

watch(statusFilter, () => {
  void refresh();
});

const viewState = computed<SessionsViewState>(() => {
  if (asyncStatus.value === 'pending' || asyncStatus.value === 'idle') {
    return { status: 'loading' };
  }

  if (asyncStatus.value === 'error' || asyncError.value) {
    return {
      status: 'error',
      message: normalizeApiError(asyncError.value).message,
    };
  }

  const sessions = sessionsResponse.value?.data ?? [];
  if (sessions.length === 0) {
    return { status: 'empty' };
  }

  return {
    status: 'success',
    sessions,
    total: sessionsResponse.value?.meta.total ?? sessions.length,
  };
});

function openCreateModal(): void {
  selectedSession.value = null;
  isModalOpen.value = true;
}

function openEditModal(session: ShootSession): void {
  selectedSession.value = session;
  isModalOpen.value = true;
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

async function handleModalChanged(): Promise<void> {
  await refresh();
}
</script>

<template>
  <div class="space-y-5">
    <section
      aria-label="En-tête et filtres des séances de tournage"
      class="rounded-xl border border-border bg-surface p-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
    >
      <div class="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
        <h1 class="font-display text-lg font-bold text-text-primary shrink-0">
          Tournages
        </h1>

        <div
          class="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-1.5 pb-0.5 sm:pb-0 min-w-0"
          role="group"
          aria-label="Filtrer par statut de séance"
        >
          <button
            type="button"
            :aria-pressed="statusFilter === ''"
            :class="[
              'min-h-[40px] px-3 rounded-full text-xs font-medium border shrink-0 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              statusFilter === ''
                ? 'bg-primary/15 text-primary border-primary/35'
                : 'bg-surface-elevated text-text-muted border-border hover:text-text-primary',
            ]"
            @click="statusFilter = ''"
          >
            Toutes
          </button>

          <button
            v-for="opt in SHOOT_SESSION_STATUS_OPTIONS"
            :key="opt.value"
            type="button"
            :aria-pressed="statusFilter === opt.value"
            :class="[
              'min-h-[40px] px-3 rounded-full text-xs font-medium border shrink-0 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              statusFilter === opt.value
                ? 'bg-primary/15 text-primary border-primary/35'
                : 'bg-surface-elevated text-text-muted border-border hover:text-text-primary',
            ]"
            @click="statusFilter = opt.value"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <div class="flex items-center justify-between lg:justify-end gap-3 shrink-0">
        <span v-if="viewState.status === 'success'" class="text-xs font-mono-num text-text-muted">
          {{ viewState.total }} {{ viewState.total > 1 ? 'séances' : 'séance' }}
        </span>

        <AppButton variant="primary" size="sm" class="min-h-[40px]" @click="openCreateModal">
          <template #icon-left>
            <Plus class="w-4 h-4" aria-hidden="true" />
          </template>
          <span>Nouvelle séance</span>
        </AppButton>
      </div>
    </section>

    <div
      v-if="viewState.status === 'loading'"
      class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
      aria-label="Chargement des séances de tournage"
    >
      <div
        v-for="idx in 3"
        :key="idx"
        class="rounded-xl border border-border bg-surface p-5 space-y-4"
      >
        <AppSkeleton variant="text" :lines="2" />
        <AppSkeleton variant="rect" height="68px" />
        <AppSkeleton variant="rect" height="44px" />
      </div>
    </div>

    <AppErrorState
      v-else-if="viewState.status === 'error'"
      title="Impossible de charger les séances"
      :message="viewState.message"
      :retrying="isRetrying"
      @retry="handleRetry"
    />

    <AppEmptyState
      v-else-if="viewState.status === 'empty'"
      :title="
        statusFilter
          ? 'Aucune séance avec ce statut'
          : 'Aucune séance de tournage planifiée'
      "
      :description="
        statusFilter
          ? 'Affichez toutes les séances ou créez une nouvelle session sur piste.'
          : 'Créez votre première séance pour préparer votre shot list et votre check-list matériel.'
      "
    >
      <template #action>
        <div class="flex flex-wrap items-center justify-center gap-2.5">
          <AppButton v-if="statusFilter" variant="outline" size="md" @click="statusFilter = ''">
            <template #icon-left>
              <RotateCcw class="w-4 h-4" aria-hidden="true" />
            </template>
            <span>Toutes les séances</span>
          </AppButton>
          <AppButton variant="primary" size="md" @click="openCreateModal">
            <template #icon-left>
              <Plus class="w-4 h-4" aria-hidden="true" />
            </template>
            <span>Créer une séance</span>
          </AppButton>
        </div>
      </template>
    </AppEmptyState>

    <div v-else class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      <ShootSessionCard
        v-for="session in viewState.sessions"
        :key="session.id"
        :session="session"
        @edit="openEditModal"
      />
    </div>

    <ShootSessionModal
      v-model="isModalOpen"
      :session="selectedSession"
      @saved="handleModalChanged"
      @deleted="handleModalChanged"
    />
  </div>
</template>
