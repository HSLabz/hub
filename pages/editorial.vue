<script setup lang="ts">
import type { UserSummary } from '#shared/types/auth';
import type {
  ContentFormat,
  ContentItem,
  ContentPillar,
  ContentStatus,
} from '#shared/types/editorial';
import { normalizeApiError } from '~/utils/api-error';
import { getContentStatusMeta } from '~/utils/editorial';

useSeoMeta({
  title: 'Pipeline Vidéos',
  description: 'Pilotez chaque vidéo de l’idée brute jusqu’à la publication sur les réseaux.',
});

type EditorialViewState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'empty' }
  | { status: 'success'; items: ContentItem[]; total: number };

const editorial = useEditorial();
const teamUsers = useTeamUsers();
const socialSettings = useSocialSettings();
const toast = useToast();

const search = ref<string>('');
const debouncedSearch = ref<string>('');
const pillar = ref<ContentPillar | ''>('');
const format = ref<ContentFormat | ''>('');
const assigneeId = ref<string>('');
const statusFilter = ref<ContentStatus | ''>('');
const viewMode = ref<'kanban' | 'list'>('kanban');

const isRetrying = ref<boolean>(false);
const movingIds = ref<string[]>([]);

const isModalOpen = ref<boolean>(false);
const selectedItemId = ref<string | null>(null);
const defaultCreateStatus = ref<ContentStatus>('IDEA');

let searchTimer: ReturnType<typeof setTimeout> | null = null;

watch(search, (value) => {
  const trimmed = value.trim();
  if (!import.meta.client) {
    debouncedSearch.value = trimmed;
    return;
  }
  if (searchTimer) {
    clearTimeout(searchTimer);
    searchTimer = null;
  }
  if (trimmed === debouncedSearch.value) {
    return;
  }
  searchTimer = setTimeout(() => {
    debouncedSearch.value = trimmed;
  }, 250);
});

onUnmounted(() => {
  if (searchTimer) {
    clearTimeout(searchTimer);
  }
});

const {
  data: pageData,
  status: asyncStatus,
  error: asyncError,
  refresh,
} = await useAsyncData('editorial-page-data', async () => {
  const [listRes, usersList] = await Promise.all([
    editorial.fetchList({
      pillar: pillar.value || undefined,
      format: format.value || undefined,
      assigneeId: assigneeId.value || undefined,
      status: statusFilter.value || undefined,
      search: debouncedSearch.value || undefined,
      limit: 100,
    }),
    teamUsers.fetchUsers(),
    socialSettings.fetchSocialSettings(),
  ]);

  return {
    items: listRes.data,
    total: listRes.meta.total,
    users: usersList,
  };
}, { lazy: true });

watch([debouncedSearch, pillar, format, assigneeId, statusFilter], () => {
  void refresh();
});

const hasActiveFilters = computed<boolean>(() =>
  Boolean(
    search.value.trim() ||
      pillar.value ||
      format.value ||
      assigneeId.value ||
      statusFilter.value,
  ),
);

const usersList = computed<readonly UserSummary[]>(() => pageData.value?.users ?? teamUsers.users.value);

const viewState = computed<EditorialViewState>(() => {
  if (asyncStatus.value === 'pending' || asyncStatus.value === 'idle') {
    return { status: 'loading' };
  }

  if (asyncStatus.value === 'error' || asyncError.value) {
    return {
      status: 'error',
      message: normalizeApiError(asyncError.value).message,
    };
  }

  const items = pageData.value?.items ?? [];
  if (items.length === 0) {
    return { status: 'empty' };
  }

  return {
    status: 'success',
    items,
    total: pageData.value?.total ?? items.length,
  };
});

const totalCount = computed<number>(() => {
  if (viewState.value.status === 'success') {
    return viewState.value.total;
  }
  return 0;
});

function resetFilters(): void {
  if (searchTimer) {
    clearTimeout(searchTimer);
    searchTimer = null;
  }
  search.value = '';
  debouncedSearch.value = '';
  pillar.value = '';
  format.value = '';
  assigneeId.value = '';
  statusFilter.value = '';
}

function openCreateModal(initialStatus: ContentStatus = 'IDEA'): void {
  selectedItemId.value = null;
  defaultCreateStatus.value = initialStatus;
  isModalOpen.value = true;
}

function openEditModal(item: ContentItem): void {
  selectedItemId.value = item.id;
  defaultCreateStatus.value = item.status;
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

async function handleMoveStatus(payload: { id: string; status: ContentStatus }): Promise<void> {
  if (movingIds.value.includes(payload.id) || !pageData.value) {
    return;
  }

  const currentItems = pageData.value.items;
  const targetIndex = currentItems.findIndex((item) => item.id === payload.id);
  if (targetIndex === -1) {
    return;
  }

  const previousItem = currentItems[targetIndex];
  if (!previousItem || previousItem.status === payload.status) {
    return;
  }

  movingIds.value = [...movingIds.value, payload.id];
  const optimisticItems = [...currentItems];
  optimisticItems[targetIndex] = {
    ...previousItem,
    status: payload.status,
  };
  pageData.value = {
    ...pageData.value,
    items: optimisticItems,
  };

  try {
    const updated = await editorial.updateItem(payload.id, { status: payload.status });
    if (statusFilter.value && updated.status !== statusFilter.value) {
      await refresh();
    } else if (pageData.value) {
      const nextItems = pageData.value.items.map((item) =>
        item.id === updated.id ? updated : item,
      );
      pageData.value = {
        ...pageData.value,
        items: nextItems,
      };
    }
    toast.success(`Statut mis à jour : ${getContentStatusMeta(payload.status).label}`);
  } catch (error: unknown) {
    if (pageData.value) {
      const revertedItems = pageData.value.items.map((item) =>
        item.id === previousItem.id ? previousItem : item,
      );
      pageData.value = {
        ...pageData.value,
        items: revertedItems,
      };
    }
    toast.error(normalizeApiError(error).message);
  } finally {
    movingIds.value = movingIds.value.filter((id) => id !== payload.id);
  }
}

async function handleModalSaved(): Promise<void> {
  await refresh();
}

async function handleModalDeleted(): Promise<void> {
  await refresh();
}
</script>

<template>
  <div class="space-y-5">
    <EditorialFiltersBar
      v-model:search="search"
      v-model:pillar="pillar"
      v-model:format="format"
      v-model:assignee-id="assigneeId"
      v-model:status="statusFilter"
      v-model:view-mode="viewMode"
      :users="usersList"
      :total-count="totalCount"
      :has-active-filters="hasActiveFilters"
      @reset="resetFilters"
      @create="openCreateModal('IDEA')"
    />

    <div
      v-if="viewState.status === 'loading'"
      class="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2.5"
      aria-label="Chargement du pipeline vidéos"
    >
      <div
        v-for="colIdx in 6"
        :key="colIdx"
        :class="[
          'min-w-0 rounded-xl border border-border bg-surface p-2 space-y-2',
          colIdx > 1 ? 'hidden md:block' : '',
        ]"
      >
        <AppSkeleton variant="rect" height="34px" />
        <AppSkeleton variant="card" height="92px" />
        <AppSkeleton variant="card" height="92px" />
      </div>
    </div>

    <AppErrorState
      v-else-if="viewState.status === 'error'"
      title="Impossible de charger le pipeline vidéos"
      :message="viewState.message"
      :retrying="isRetrying"
      @retry="handleRetry"
    />

    <AppEmptyState
      v-else-if="viewState.status === 'empty'"
      :title="hasActiveFilters ? 'Aucune vidéo ne correspond aux filtres' : 'Aucune vidéo dans le pipeline'"
      :description="
        hasActiveFilters
          ? 'Ajustez la recherche, le pilier ou l’assignation pour retrouver vos contenus.'
          : 'Ajoutez votre première idée vidéo pour suivre son avancement du script à la publication.'
      "
      :action-label="hasActiveFilters ? 'Réinitialiser les filtres' : 'Créer une première vidéo'"
      @action="hasActiveFilters ? resetFilters() : openCreateModal('IDEA')"
    />

    <template v-else>
      <EditorialKanbanBoard
        v-if="viewMode === 'kanban'"
        :items="viewState.items"
        :moving-ids="movingIds"
        @open="openEditModal"
        @move-status="handleMoveStatus"
        @create-in-status="openCreateModal"
      />

      <EditorialListView
        v-else
        :items="viewState.items"
        :moving-ids="movingIds"
        @open="openEditModal"
        @move-status="handleMoveStatus"
      />
    </template>

    <EditorialItemModal
      v-model="isModalOpen"
      :item-id="selectedItemId"
      :default-status="defaultCreateStatus"
      :users="usersList"
      @saved="handleModalSaved"
      @deleted="handleModalDeleted"
    />
  </div>
</template>
