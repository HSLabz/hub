<script setup lang="ts">
import type { UserSummary } from '#shared/types/auth';
import type {
  GearBudgetSummary,
  GearCategory,
  GearItem,
  GearStatus,
} from '#shared/types/gear';
import { normalizeApiError } from '~/utils/api-error';

useSeoMeta({
  title: 'Matos & Budget',
  description: 'Inventaire matériel du studio, achats partagés et balance financière du duo.',
});

type GearInitialState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: GearItem[]; total: number; summary: GearBudgetSummary };

const gear = useGear();
const teamUsers = useTeamUsers();
const { user } = useAuth();
const toast = useToast();

const search = ref<string>('');
const debouncedSearch = ref<string>('');
const statusFilter = ref<GearStatus | ''>('');
const categoryFilter = ref<GearCategory | ''>('');
const paidByUserIdFilter = ref<string>('');

const isRetrying = ref<boolean>(false);
const busyItemIds = ref<string[]>([]);

const isModalOpen = ref<boolean>(false);
const selectedItem = ref<GearItem | null>(null);
const initialStatusOverride = ref<GearStatus | null>(null);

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
} = await useAsyncData('gear-page-data', async () => {
  const [listRes, summary, usersList] = await Promise.all([
    gear.fetchItems({
      status: statusFilter.value || undefined,
      category: categoryFilter.value || undefined,
      paidByUserId: paidByUserIdFilter.value || undefined,
      search: debouncedSearch.value || undefined,
      limit: 100,
    }),
    gear.fetchSummary(),
    teamUsers.fetchUsers(),
  ]);

  return {
    items: listRes.data,
    total: listRes.meta.total,
    summary,
    users: usersList,
  };
}, { lazy: true });

watch([debouncedSearch, statusFilter, categoryFilter, paidByUserIdFilter], () => {
  void refresh();
});

const hasActiveFilters = computed<boolean>(() =>
  Boolean(
    search.value.trim() ||
      statusFilter.value ||
      categoryFilter.value ||
      paidByUserIdFilter.value,
  ),
);

const usersList = computed<readonly UserSummary[]>(
  () => pageData.value?.users ?? teamUsers.users.value,
);

const viewState = computed<GearInitialState>(() => {
  if (!pageData.value) {
    if (asyncStatus.value === 'pending' || asyncStatus.value === 'idle') {
      return { status: 'loading' };
    }

    return {
      status: 'error',
      message: asyncError.value
        ? normalizeApiError(asyncError.value).message
        : 'Erreur de chargement du matériel.',
    };
  }

  return {
    status: 'ready',
    items: pageData.value.items,
    total: pageData.value.total,
    summary: pageData.value.summary,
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
      : 'Impossible d’actualiser la liste du matériel.';
  }
  return null;
});

const totalCount = computed<number>(() =>
  viewState.value.status === 'ready' ? viewState.value.total : 0,
);

function resetFilters(): void {
  if (searchTimer) {
    clearTimeout(searchTimer);
    searchTimer = null;
  }
  search.value = '';
  debouncedSearch.value = '';
  statusFilter.value = '';
  categoryFilter.value = '';
  paidByUserIdFilter.value = '';
}

function openCreateModal(): void {
  selectedItem.value = null;
  initialStatusOverride.value = null;
  isModalOpen.value = true;
}

function openEditModal(item: GearItem): void {
  selectedItem.value = item;
  initialStatusOverride.value = null;
  isModalOpen.value = true;
}

async function handleMarkOwned(item: GearItem): Promise<void> {
  if (!item.paidByUserId) {
    selectedItem.value = item;
    initialStatusOverride.value = 'OWNED';
    isModalOpen.value = true;
    return;
  }

  if (busyItemIds.value.includes(item.id)) {
    return;
  }

  busyItemIds.value = [...busyItemIds.value, item.id];
  try {
    await gear.updateItem(item.id, { status: 'OWNED' });
    toast.success(`« ${item.name} » marqué comme acheté.`);
    await refresh();
  } catch (error: unknown) {
    toast.error(normalizeApiError(error).message);
  } finally {
    busyItemIds.value = busyItemIds.value.filter((id) => id !== item.id);
  }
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
    <div v-if="viewState.status === 'loading'" class="space-y-5" aria-label="Chargement du matériel">
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <AppSkeleton v-for="idx in 4" :key="idx" variant="card" height="110px" />
      </div>
      <AppSkeleton variant="rect" height="108px" />
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <AppSkeleton v-for="idx in 3" :key="idx" variant="card" height="180px" />
      </div>
    </div>

    <AppErrorState
      v-else-if="viewState.status === 'error'"
      title="Impossible de charger l’inventaire matériel"
      :message="viewState.message"
      :retrying="isRetrying"
      @retry="handleRetry"
    />

    <template v-else>
      <GearBalanceBanner
        :summary="viewState.summary"
        :current-user-id="user?.id ?? null"
      />

      <GearFiltersBar
        v-model:search="search"
        v-model:status="statusFilter"
        v-model:category="categoryFilter"
        v-model:paid-by-user-id="paidByUserIdFilter"
        :users="usersList"
        :total-count="totalCount"
        :has-active-filters="hasActiveFilters"
        :refreshing="isRefreshing"
        @reset="resetFilters"
        @create="openCreateModal"
      />

      <AppErrorState
        v-if="refreshError"
        title="Impossible d’actualiser l’inventaire matériel"
        :message="refreshError"
        :retrying="isRetrying"
        @retry="handleRetry"
      />

      <div
        v-else-if="isRefreshing && viewState.items.length === 0"
        class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        aria-label="Actualisation de la liste du matériel"
      >
        <AppSkeleton v-for="idx in 3" :key="idx" variant="card" height="180px" />
      </div>

      <AppEmptyState
        v-else-if="viewState.items.length === 0"
        :title="hasActiveFilters ? 'Aucun équipement ne correspond aux filtres' : 'Aucun équipement enregistré'"
        :description="
          hasActiveFilters
            ? 'Modifiez la recherche, le statut ou le payeur pour retrouver votre matériel.'
            : 'Ajoutez votre premier boîtier, micro ou wishlist pour suivre la balance financière du duo.'
        "
        :action-label="hasActiveFilters ? 'Réinitialiser les filtres' : 'Ajouter un équipement'"
        @action="hasActiveFilters ? resetFilters() : openCreateModal()"
      />

      <div
        v-else
        :class="[
          'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 transition-opacity duration-150',
          isRefreshing ? 'opacity-65' : '',
        ]"
        :aria-busy="isRefreshing ? 'true' : undefined"
      >
        <GearItemCard
          v-for="item in viewState.items"
          :key="item.id"
          :item="item"
          :busy="busyItemIds.includes(item.id)"
          @edit="openEditModal"
          @mark-owned="handleMarkOwned"
        />
      </div>
    </template>

    <GearItemModal
      v-model="isModalOpen"
      :item="selectedItem"
      :initial-status-override="initialStatusOverride"
      :users="usersList"
      @saved="handleModalChanged"
      @deleted="handleModalChanged"
    />
  </div>
</template>
