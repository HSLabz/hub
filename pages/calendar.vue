<script setup lang="ts">
import type {
  PlatformGroup,
  PublicationSlot,
  PublicationSlotStatus,
} from '#shared/types/calendar';
import type { ContentItem } from '#shared/types/editorial';
import { normalizeApiError } from '~/utils/api-error';
import {
  addDaysToDateKey,
  addMonthsToDateKey,
  getLocalMonthGrid,
  getLocalWeekGrid,
  getMonthGrid,
  getPlatformMeta,
  getSlotStatusMeta,
  getWeekGrid,
  groupSlotsByDateKey,
  groupSlotsByLocalDateKey,
  toLocalDateKey,
  toUtcDateKey,
} from '~/utils/calendar';

useSeoMeta({
  title: 'Planning',
  description: 'Calendrier éditorial multi-plateformes Instagram, TikTok et YouTube.',
});

type CalendarViewState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'empty' }
  | { status: 'success'; slots: PublicationSlot[]; total: number };

const calendar = useCalendar();
const socialSettings = useSocialSettings();
const toast = useToast();

const useClientLocal = ref<boolean>(false);
const todayDateKey = useState<string>('sm_calendar_today_key', () => toUtcDateKey(new Date()));
const anchorDateKey = useState<string>('sm_calendar_anchor_key', () => todayDateKey.value);

const viewMode = ref<'week' | 'month'>('week');
const platformGroup = ref<PlatformGroup | ''>('');
const statusFilter = ref<PublicationSlotStatus | ''>('');

const isRetrying = ref<boolean>(false);
const showEmptyGrid = ref<boolean>(false);
const updatingIds = ref<string[]>([]);

const isModalOpen = ref<boolean>(false);
const selectedSlot = ref<PublicationSlot | null>(null);
const defaultDateKey = ref<string | null>(null);

const gridRange = computed(() => {
  if (useClientLocal.value) {
    return viewMode.value === 'week'
      ? getLocalWeekGrid(anchorDateKey.value, todayDateKey.value)
      : getLocalMonthGrid(anchorDateKey.value, todayDateKey.value);
  }
  return viewMode.value === 'week'
    ? getWeekGrid(anchorDateKey.value, todayDateKey.value)
    : getMonthGrid(anchorDateKey.value, todayDateKey.value);
});

const [
  {
    data: slotsResponse,
    status: asyncStatus,
    error: asyncError,
    refresh,
  },
  {
    data: contentOptionsData,
    error: contentOptionsError,
    refresh: refreshContentOptions,
  },
] = await Promise.all([
  useAsyncData('calendar-page-data', async () => {
    const [slotsRes] = await Promise.all([
      calendar.fetchSlots({
        from: gridRange.value.fromIso,
        to: gridRange.value.toIso,
        platformGroup: platformGroup.value || undefined,
        status: statusFilter.value || undefined,
        limit: 200,
      }),
      socialSettings.fetchSocialSettings(),
    ]);
    return slotsRes;
  }, { lazy: true }),
  useAsyncData('calendar-content-options', () => calendar.fetchContentOptions(), { lazy: true }),
]);

onMounted(() => {
  const prevFrom = gridRange.value.fromIso;
  const prevTo = gridRange.value.toIso;
  const localToday = toLocalDateKey(new Date());
  const wasOnToday = anchorDateKey.value === todayDateKey.value;

  todayDateKey.value = localToday;
  if (wasOnToday) {
    anchorDateKey.value = localToday;
  }
  useClientLocal.value = true;

  if (gridRange.value.fromIso !== prevFrom || gridRange.value.toIso !== prevTo) {
    void refresh();
  }
});

watch([anchorDateKey, viewMode, platformGroup, statusFilter], () => {
  showEmptyGrid.value = false;
  void refresh();
});

watch(
  () => socialSettings.enabledPlatforms.value,
  () => {
    if (platformGroup.value && !socialSettings.isPlatformEnabled(platformGroup.value)) {
      platformGroup.value = '';
    }
  },
  { immediate: true },
);

const hasActiveFilters = computed<boolean>(() =>
  Boolean(platformGroup.value || statusFilter.value),
);

const viewState = computed<CalendarViewState>(() => {
  if (asyncStatus.value === 'pending' || asyncStatus.value === 'idle') {
    return { status: 'loading' };
  }

  if (asyncStatus.value === 'error' || asyncError.value) {
    return {
      status: 'error',
      message: normalizeApiError(asyncError.value).message,
    };
  }

  const rawSlots = slotsResponse.value?.data ?? [];
  const slots = rawSlots.filter((slot) =>
    socialSettings.isPlatformEnabled(getPlatformMeta(slot.platform).group),
  );
  if (slots.length === 0) {
    return { status: 'empty' };
  }

  return {
    status: 'success',
    slots,
    total:
      rawSlots.length !== slots.length
        ? slots.length
        : (slotsResponse.value?.meta.total ?? slots.length),
  };
});

const contentOptions = computed<readonly ContentItem[]>(() => contentOptionsData.value ?? []);

const slotsByDate = computed<Record<string, PublicationSlot[]>>(() => {
  if (viewState.value.status !== 'success') {
    return {};
  }
  return useClientLocal.value
    ? groupSlotsByLocalDateKey(viewState.value.slots)
    : groupSlotsByDateKey(viewState.value.slots);
});

const totalCount = computed<number>(() =>
  viewState.value.status === 'success' ? viewState.value.total : 0,
);

function handlePrev(): void {
  anchorDateKey.value =
    viewMode.value === 'week'
      ? addDaysToDateKey(anchorDateKey.value, -7)
      : addMonthsToDateKey(anchorDateKey.value, -1);
}

function handleNext(): void {
  anchorDateKey.value =
    viewMode.value === 'week'
      ? addDaysToDateKey(anchorDateKey.value, 7)
      : addMonthsToDateKey(anchorDateKey.value, 1);
}

function handleToday(): void {
  const today = import.meta.client ? toLocalDateKey(new Date()) : toUtcDateKey(new Date());
  todayDateKey.value = today;
  anchorDateKey.value = today;
}

function resetFilters(): void {
  platformGroup.value = '';
  statusFilter.value = '';
}

function openCreateModal(dateKey: string | null = null): void {
  selectedSlot.value = null;
  defaultDateKey.value =
    dateKey ?? (import.meta.client ? toLocalDateKey(new Date()) : todayDateKey.value);
  isModalOpen.value = true;
}

function openEditModal(slotItem: PublicationSlot): void {
  selectedSlot.value = slotItem;
  defaultDateKey.value = null;
  isModalOpen.value = true;
}

async function handleRetry(): Promise<void> {
  if (isRetrying.value) {
    return;
  }
  isRetrying.value = true;
  try {
    await refresh();
    if (contentOptionsError.value) {
      await refreshContentOptions();
    }
  } finally {
    isRetrying.value = false;
  }
}

async function handleQuickStatus(payload: {
  id: string;
  status: PublicationSlotStatus;
}): Promise<void> {
  if (updatingIds.value.includes(payload.id) || !slotsResponse.value) {
    return;
  }

  updatingIds.value = [...updatingIds.value, payload.id];
  try {
    const updated = await calendar.updateSlot(payload.id, { status: payload.status });
    if (statusFilter.value && updated.status !== statusFilter.value) {
      await refresh();
    } else if (slotsResponse.value) {
      slotsResponse.value = {
        ...slotsResponse.value,
        data: slotsResponse.value.data.map((slot) => (slot.id === updated.id ? updated : slot)),
      };
    }
    toast.success(`Créneau passé à « ${getSlotStatusMeta(updated.status).label} ».`);
  } catch (error: unknown) {
    toast.error(normalizeApiError(error).message);
  } finally {
    updatingIds.value = updatingIds.value.filter((id) => id !== payload.id);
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
    <CalendarToolbar
      v-model:view-mode="viewMode"
      v-model:platform-group="platformGroup"
      v-model:status="statusFilter"
      :period-label="gridRange.periodLabel"
      :total-count="totalCount"
      :has-active-filters="hasActiveFilters"
      @prev="handlePrev"
      @today="handleToday"
      @next="handleNext"
      @create="openCreateModal(null)"
      @reset-filters="resetFilters"
    />

    <div
      v-if="viewState.status === 'loading'"
      class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 min-w-0"
      aria-label="Chargement du planning éditorial"
    >
      <div
        v-for="idx in 7"
        :key="idx"
        :class="[
          'min-w-0 rounded-xl border border-border bg-surface p-3 space-y-2.5',
          idx > 2 ? 'hidden md:block' : '',
        ]"
      >
        <AppSkeleton variant="rect" height="32px" />
        <AppSkeleton variant="card" height="96px" />
      </div>
    </div>

    <AppErrorState
      v-else-if="viewState.status === 'error'"
      title="Impossible de charger le planning"
      :message="viewState.message"
      :retrying="isRetrying"
      @retry="handleRetry"
    />

    <div v-else-if="viewState.status === 'empty' && !showEmptyGrid" class="space-y-4">
      <AppEmptyState
        :title="
          hasActiveFilters
            ? 'Aucun créneau pour ces filtres sur la période'
            : 'Aucun créneau planifié sur cette période'
        "
        :description="
          hasActiveFilters
            ? 'Modifiez le filtre plateforme ou statut, ou changez de semaine.'
            : 'Planifiez une sortie Instagram, TikTok ou YouTube pour garder votre cadence régulière.'
        "
      >
        <template #action>
          <div class="flex flex-wrap items-center justify-center gap-2.5">
            <AppButton
              v-if="hasActiveFilters"
              variant="outline"
              size="md"
              @click="resetFilters"
            >
              Réinitialiser les filtres
            </AppButton>
            <AppButton variant="primary" size="md" @click="openCreateModal(null)">
              Planifier un créneau
            </AppButton>
            <AppButton variant="ghost" size="md" @click="showEmptyGrid = true">
              Afficher la grille
            </AppButton>
          </div>
        </template>
      </AppEmptyState>
    </div>

    <CalendarGrid
      v-else
      :view-mode="viewMode"
      :days="gridRange.days"
      :slots-by-date="slotsByDate"
      :updating-ids="updatingIds"
      @open-slot="openEditModal"
      @quick-status="handleQuickStatus"
      @create-on-date="openCreateModal"
    />

    <PublicationSlotModal
      v-model="isModalOpen"
      :slot-item="selectedSlot"
      :default-date-key="defaultDateKey"
      :content-options="contentOptions"
      @saved="handleModalSaved"
      @deleted="handleModalDeleted"
    />
  </div>
</template>
