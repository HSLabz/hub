<script setup lang="ts">
import { ArrowLeft, CalendarClock, CloudSun, MapPin, Pencil } from 'lucide-vue-next';
import type { ContentItem } from '#shared/types/editorial';
import type { GearItem } from '#shared/types/gear';
import type {
  CreateShootGearCheckInput,
  CreateShotItemInput,
  ShootSessionDetail,
  ShootSessionStatus,
} from '#shared/types/rushes';
import type { ShotUpdateRequest } from '~/components/rushes/ShotItemCard.vue';
import { ApiClientError, normalizeApiError } from '~/utils/api-error';
import { formatLocalShortDateTime, formatUtcShortDateTime } from '~/utils/calendar';
import {
  computeGearCheckCounts,
  computeShotCounts,
  getShootSessionStatusMeta,
  SHOOT_SESSION_STATUS_OPTIONS,
} from '~/utils/rushes';

useSeoMeta({
  title: 'Mode Terrain — Tournage',
  description: 'Shot list tactile et check-list matériel en direct au bord de la piste.',
});

type SessionDetailState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; session: ShootSessionDetail };

const route = useRoute();
const rushes = useRushes();
const toast = useToast();

const sessionId = computed<string>(() => String(route.params.id ?? ''));

const mobileTab = ref<'shots' | 'gear'>('shots');
const onlyPendingShots = ref<boolean>(false);
const isRetrying = ref<boolean>(false);
const isSessionModalOpen = ref<boolean>(false);
const isUpdatingSessionStatus = ref<boolean>(false);

const busyShotIds = ref<string[]>([]);
const creatingShot = ref<boolean>(false);
const shotCreateFieldErrors = ref<Record<string, string>>({});
const shotCreateFormError = ref<string | null>(null);
const shotResetTrigger = ref<number>(0);

const busyCheckIds = ref<string[]>([]);
const creatingCheck = ref<boolean>(false);
const importingGear = ref<boolean>(false);
const checkCreateFieldErrors = ref<Record<string, string>>({});
const checkCreateFormError = ref<string | null>(null);
const checkResetTrigger = ref<number>(0);

const {
  data: pageData,
  status: asyncStatus,
  error: asyncError,
  refresh,
} = await useAsyncData(
  () => `rushes-session-${sessionId.value}`,
  async () => {
    const [session, contentOptions, ownedGearItems] = await Promise.all([
      rushes.fetchSessionDetail(sessionId.value),
      rushes.fetchContentOptions(),
      rushes.fetchOwnedGearOptions(),
    ]);
    return {
      session,
      contentOptions,
      ownedGearItems,
    };
  },
  {
    watch: [sessionId],
    lazy: true,
  },
);

const detailState = computed<SessionDetailState>(() => {
  if (asyncStatus.value === 'pending' || asyncStatus.value === 'idle') {
    return { status: 'loading' };
  }

  if (asyncStatus.value === 'error' || asyncError.value || !pageData.value?.session) {
    return {
      status: 'error',
      message: asyncError.value
        ? normalizeApiError(asyncError.value).message
        : 'Séance introuvable.',
    };
  }

  return {
    status: 'success',
    session: pageData.value.session,
  };
});

const contentOptions = computed<readonly ContentItem[]>(
  () => pageData.value?.contentOptions ?? [],
);

const ownedGearItems = computed<readonly GearItem[]>(
  () => pageData.value?.ownedGearItems ?? [],
);

const remainingShotsCount = computed<number>(() => {
  if (detailState.value.status !== 'success') {
    return 0;
  }
  const counts = detailState.value.session.shotCounts;
  return counts.todo + counts.retake;
});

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

async function handleSessionStatusChange(event: Event): Promise<void> {
  if (detailState.value.status !== 'success' || isUpdatingSessionStatus.value || !pageData.value) {
    return;
  }
  const target = event.target as HTMLSelectElement;
  const previousStatus = detailState.value.session.status;
  const nextStatus = target.value as ShootSessionStatus;
  if (!nextStatus || nextStatus === previousStatus) {
    return;
  }

  isUpdatingSessionStatus.value = true;
  try {
    const updated = await rushes.updateSession(sessionId.value, { status: nextStatus });
    pageData.value = {
      ...pageData.value,
      session: updated,
    };
    toast.success(`Séance marquée : ${getShootSessionStatusMeta(updated.status).label}`);
  } catch (error: unknown) {
    target.value = previousStatus;
    toast.error(normalizeApiError(error).message);
  } finally {
    isUpdatingSessionStatus.value = false;
  }
}

async function handleCreateShot(input: CreateShotItemInput): Promise<void> {
  if (creatingShot.value || !pageData.value) {
    return;
  }

  creatingShot.value = true;
  shotCreateFieldErrors.value = {};
  shotCreateFormError.value = null;

  try {
    const created = await rushes.createShot(sessionId.value, input);
    const nextShots = [...pageData.value.session.shots, created];
    pageData.value = {
      ...pageData.value,
      session: {
        ...pageData.value.session,
        shots: nextShots,
        shotCounts: computeShotCounts(nextShots),
      },
    };
    shotResetTrigger.value += 1;
    toast.success('Plan ajouté à la shot list.');
  } catch (error: unknown) {
    if (error instanceof ApiClientError && error.code === 'VALIDATION_ERROR') {
      shotCreateFieldErrors.value = error.fieldErrors;
      if (Object.keys(error.fieldErrors).length === 0) {
        shotCreateFormError.value = error.message;
      }
    } else {
      shotCreateFormError.value = normalizeApiError(error).message;
    }
  } finally {
    creatingShot.value = false;
  }
}

async function handleUpdateShot(payload: ShotUpdateRequest): Promise<void> {
  if (busyShotIds.value.includes(payload.shotId) || !pageData.value) {
    return;
  }

  const previousShot = pageData.value.session.shots.find((shot) => shot.id === payload.shotId);
  if (!previousShot) {
    return;
  }

  busyShotIds.value = [...busyShotIds.value, payload.shotId];

  if (payload.patch.status) {
    const nextStatus = payload.patch.status;
    const optimisticShots = pageData.value.session.shots.map((shot) =>
      shot.id === payload.shotId ? { ...shot, status: nextStatus } : shot,
    );
    pageData.value = {
      ...pageData.value,
      session: {
        ...pageData.value.session,
        shots: optimisticShots,
        shotCounts: computeShotCounts(optimisticShots),
      },
    };
  }

  try {
    const updated = await rushes.updateShot(sessionId.value, payload.shotId, payload.patch);
    if (pageData.value) {
      const nextShots = pageData.value.session.shots.map((shot) =>
        shot.id === updated.id ? updated : shot,
      );
      pageData.value = {
        ...pageData.value,
        session: {
          ...pageData.value.session,
          shots: nextShots,
          shotCounts: computeShotCounts(nextShots),
        },
      };
    }
    payload.onSuccess?.();
    if (payload.patch.status === 'SHOT') {
      toast.success('Plan marqué comme tourné.');
    } else if (payload.patch.status === 'RETAKE') {
      toast.warning('Plan marqué à refaire.');
    } else {
      toast.success('Plan mis à jour.');
    }
  } catch (error: unknown) {
    if (pageData.value) {
      const revertedShots = pageData.value.session.shots.map((shot) =>
        shot.id === previousShot.id ? previousShot : shot,
      );
      pageData.value = {
        ...pageData.value,
        session: {
          ...pageData.value.session,
          shots: revertedShots,
          shotCounts: computeShotCounts(revertedShots),
        },
      };
    }
    const message = normalizeApiError(error).message;
    payload.onError?.(message);
    toast.error(message);
  } finally {
    busyShotIds.value = busyShotIds.value.filter((id) => id !== payload.shotId);
  }
}

async function handleDeleteShot(shotId: string): Promise<void> {
  if (busyShotIds.value.includes(shotId) || !pageData.value) {
    return;
  }

  busyShotIds.value = [...busyShotIds.value, shotId];
  try {
    await rushes.deleteShot(sessionId.value, shotId);
    if (pageData.value) {
      const nextShots = pageData.value.session.shots.filter((shot) => shot.id !== shotId);
      pageData.value = {
        ...pageData.value,
        session: {
          ...pageData.value.session,
          shots: nextShots,
          shotCounts: computeShotCounts(nextShots),
        },
      };
    }
    toast.success('Plan supprimé.');
  } catch (error: unknown) {
    toast.error(normalizeApiError(error).message);
  } finally {
    busyShotIds.value = busyShotIds.value.filter((id) => id !== shotId);
  }
}

async function handleCreateGearCheck(input: CreateShootGearCheckInput): Promise<void> {
  if (creatingCheck.value || !pageData.value) {
    return;
  }

  creatingCheck.value = true;
  checkCreateFieldErrors.value = {};
  checkCreateFormError.value = null;

  try {
    const created = await rushes.createGearCheck(sessionId.value, input);
    const nextChecks = [...pageData.value.session.gearChecks, created];
    pageData.value = {
      ...pageData.value,
      session: {
        ...pageData.value.session,
        gearChecks: nextChecks,
        gearCheckCounts: computeGearCheckCounts(nextChecks),
      },
    };
    checkResetTrigger.value += 1;
    toast.success('Équipement ajouté à la check-list.');
  } catch (error: unknown) {
    if (error instanceof ApiClientError && error.code === 'VALIDATION_ERROR') {
      checkCreateFieldErrors.value = error.fieldErrors;
      if (Object.keys(error.fieldErrors).length === 0) {
        checkCreateFormError.value = error.message;
      }
    } else {
      checkCreateFormError.value = normalizeApiError(error).message;
    }
  } finally {
    creatingCheck.value = false;
  }
}

async function handleImportGear(gearItem: GearItem): Promise<void> {
  if (importingGear.value || !pageData.value) {
    return;
  }

  const alreadyImported = pageData.value.session.gearChecks.some(
    (check) => check.gearItemId === gearItem.id,
  );
  if (alreadyImported) {
    return;
  }

  importingGear.value = true;
  try {
    const label = gearItem.name.trim().slice(0, 120);
    const created = await rushes.createGearCheck(sessionId.value, {
      label,
      gearItemId: gearItem.id,
      isChecked: false,
    });
    const nextChecks = [...pageData.value.session.gearChecks, created];
    pageData.value = {
      ...pageData.value,
      session: {
        ...pageData.value.session,
        gearChecks: nextChecks,
        gearCheckCounts: computeGearCheckCounts(nextChecks),
      },
    };
    toast.success(`« ${label} » importé dans la check-list.`);
  } catch (error: unknown) {
    toast.error(normalizeApiError(error).message);
  } finally {
    importingGear.value = false;
  }
}

async function handleToggleGearCheck(payload: {
  checkId: string;
  isChecked: boolean;
}): Promise<void> {
  if (busyCheckIds.value.includes(payload.checkId) || !pageData.value) {
    return;
  }

  const previousCheck = pageData.value.session.gearChecks.find(
    (check) => check.id === payload.checkId,
  );
  if (!previousCheck) {
    return;
  }

  busyCheckIds.value = [...busyCheckIds.value, payload.checkId];
  const optimisticChecks = pageData.value.session.gearChecks.map((check) =>
    check.id === payload.checkId ? { ...check, isChecked: payload.isChecked } : check,
  );
  pageData.value = {
    ...pageData.value,
    session: {
      ...pageData.value.session,
      gearChecks: optimisticChecks,
      gearCheckCounts: computeGearCheckCounts(optimisticChecks),
    },
  };

  try {
    const updated = await rushes.updateGearCheck(sessionId.value, payload.checkId, {
      isChecked: payload.isChecked,
    });
    if (pageData.value) {
      const nextChecks = pageData.value.session.gearChecks.map((check) =>
        check.id === updated.id ? updated : check,
      );
      pageData.value = {
        ...pageData.value,
        session: {
          ...pageData.value.session,
          gearChecks: nextChecks,
          gearCheckCounts: computeGearCheckCounts(nextChecks),
        },
      };
    }
  } catch (error: unknown) {
    if (pageData.value) {
      const revertedChecks = pageData.value.session.gearChecks.map((check) =>
        check.id === previousCheck.id ? previousCheck : check,
      );
      pageData.value = {
        ...pageData.value,
        session: {
          ...pageData.value.session,
          gearChecks: revertedChecks,
          gearCheckCounts: computeGearCheckCounts(revertedChecks),
        },
      };
    }
    toast.error(normalizeApiError(error).message);
  } finally {
    busyCheckIds.value = busyCheckIds.value.filter((id) => id !== payload.checkId);
  }
}

async function handleDeleteGearCheck(checkId: string): Promise<void> {
  if (busyCheckIds.value.includes(checkId) || !pageData.value) {
    return;
  }

  busyCheckIds.value = [...busyCheckIds.value, checkId];
  try {
    await rushes.deleteGearCheck(sessionId.value, checkId);
    if (pageData.value) {
      const nextChecks = pageData.value.session.gearChecks.filter((check) => check.id !== checkId);
      pageData.value = {
        ...pageData.value,
        session: {
          ...pageData.value.session,
          gearChecks: nextChecks,
          gearCheckCounts: computeGearCheckCounts(nextChecks),
        },
      };
    }
    toast.success('Élément retiré de la check-list.');
  } catch (error: unknown) {
    toast.error(normalizeApiError(error).message);
  } finally {
    busyCheckIds.value = busyCheckIds.value.filter((id) => id !== checkId);
  }
}

function handleSessionSaved(updated: ShootSessionDetail): void {
  if (pageData.value) {
    pageData.value = {
      ...pageData.value,
      session: updated,
    };
  }
}

async function handleSessionDeleted(): Promise<void> {
  await navigateTo('/rushes');
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex items-center justify-between gap-3 flex-wrap">
      <NuxtLink
        to="/rushes"
        class="inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 rounded-lg border border-border bg-surface text-sm font-medium text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <ArrowLeft class="w-4 h-4" aria-hidden="true" />
        <span>Toutes les séances</span>
      </NuxtLink>

      <AppBadge variant="primary" size="md" dot>Mode Terrain</AppBadge>
    </div>

    <div v-if="detailState.status === 'loading'" class="space-y-4">
      <AppSkeleton variant="card" height="140px" />
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <AppSkeleton class="lg:col-span-7" variant="card" height="320px" />
        <AppSkeleton class="lg:col-span-5" variant="card" height="320px" />
      </div>
    </div>

    <AppErrorState
      v-else-if="detailState.status === 'error'"
      title="Impossible de charger la séance de tournage"
      :message="detailState.message"
      :retrying="isRetrying"
      @retry="handleRetry"
    />

    <template v-else>
      <section class="rounded-xl border border-border bg-surface p-4 sm:p-5 space-y-4">
        <div class="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div class="space-y-2 min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <AppBadge
                :variant="getShootSessionStatusMeta(detailState.session.status).badgeVariant"
                size="sm"
                dot
              >
                {{ getShootSessionStatusMeta(detailState.session.status).label }}
              </AppBadge>
              <span class="inline-flex items-center gap-1.5 text-xs font-mono-num text-text-muted">
                <CalendarClock class="w-3.5 h-3.5" aria-hidden="true" />
                <ClientOnly>
                  {{ formatLocalShortDateTime(detailState.session.scheduledAt) }}
                  <template #fallback>{{ formatUtcShortDateTime(detailState.session.scheduledAt) }}</template>
                </ClientOnly>
              </span>
            </div>

            <h2 class="font-display text-xl sm:text-2xl font-bold text-text-primary min-w-0 break-words [overflow-wrap:anywhere]">
              {{ detailState.session.title }}
            </h2>

            <div class="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs sm:text-sm text-text-muted min-w-0">
              <span v-if="detailState.session.location" class="inline-flex items-center gap-1.5 min-w-0 break-words">
                <MapPin class="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                <span>{{ detailState.session.location }}</span>
              </span>
              <span v-if="detailState.session.weatherNotes" class="inline-flex items-center gap-1.5 min-w-0 break-words">
                <CloudSun class="w-4 h-4 text-text-muted shrink-0" aria-hidden="true" />
                <span>{{ detailState.session.weatherNotes }}</span>
              </span>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2.5 shrink-0">
            <label for="field-session-status" class="sr-only">Statut de la séance</label>
            <select
              id="field-session-status"
              :value="detailState.session.status"
              :disabled="isUpdatingSessionStatus"
              class="min-h-[44px] px-3 py-2 rounded-lg border border-border bg-surface-elevated text-base sm:text-sm font-medium text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
              @change="handleSessionStatusChange"
            >
              <option
                v-for="opt in SHOOT_SESSION_STATUS_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </option>
            </select>

            <AppButton
              variant="outline"
              size="md"
              @click="isSessionModalOpen = true"
            >
              <template #icon-left>
                <Pencil class="w-4 h-4" aria-hidden="true" />
              </template>
              <span>Modifier</span>
            </AppButton>
          </div>
        </div>
      </section>

      <div
        role="tablist"
        aria-label="Sections du mode terrain"
        class="lg:hidden grid grid-cols-2 gap-2 p-1 rounded-xl border border-border bg-surface"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="mobileTab === 'shots'"
          :class="[
            'min-h-[44px] px-2.5 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors flex items-center justify-center gap-1.5 sm:gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            mobileTab === 'shots'
              ? 'bg-primary text-white'
              : 'text-text-muted hover:text-text-primary',
          ]"
          @click="mobileTab = 'shots'"
        >
          <span>Plans</span>
          <span
            :class="[
              'font-mono-num text-xs px-1.5 py-0.5 rounded-full',
              mobileTab === 'shots'
                ? 'bg-black/20 text-white'
                : 'bg-surface-elevated border border-border text-text-muted',
            ]"
          >
            {{ remainingShotsCount }}/{{ detailState.session.shotCounts.total }}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="mobileTab === 'gear'"
          :class="[
            'min-h-[44px] px-2.5 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors flex items-center justify-center gap-1.5 sm:gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            mobileTab === 'gear'
              ? 'bg-primary text-white'
              : 'text-text-muted hover:text-text-primary',
          ]"
          @click="mobileTab = 'gear'"
        >
          <span>Matos</span>
          <span
            :class="[
              'font-mono-num text-xs px-1.5 py-0.5 rounded-full',
              mobileTab === 'gear'
                ? 'bg-black/20 text-white'
                : 'bg-surface-elevated border border-border text-text-muted',
            ]"
          >
            {{ detailState.session.gearCheckCounts.checked }}/{{ detailState.session.gearCheckCounts.total }}
          </span>
        </button>
      </div>

      <div class="lg:grid lg:grid-cols-12 lg:gap-6 items-start">
        <div :class="['min-w-0 lg:col-span-7', mobileTab === 'shots' ? 'block' : 'hidden lg:block']">
          <ShotListPanel
            v-model:only-pending="onlyPendingShots"
            :shots="detailState.session.shots"
            :shot-counts="detailState.session.shotCounts"
            :content-options="contentOptions"
            :busy-shot-ids="busyShotIds"
            :creating-shot="creatingShot"
            :create-field-errors="shotCreateFieldErrors"
            :create-form-error="shotCreateFormError"
            :reset-trigger="shotResetTrigger"
            @create-shot="handleCreateShot"
            @update-shot="handleUpdateShot"
            @delete-shot="handleDeleteShot"
          />
        </div>

        <div :class="['min-w-0 lg:col-span-5', mobileTab === 'gear' ? 'block' : 'hidden lg:block']">
          <GearCheckPanel
            :gear-checks="detailState.session.gearChecks"
            :gear-check-counts="detailState.session.gearCheckCounts"
            :busy-check-ids="busyCheckIds"
            :owned-gear-items="ownedGearItems"
            :importing-gear="importingGear"
            :creating-check="creatingCheck"
            :create-field-errors="checkCreateFieldErrors"
            :create-form-error="checkCreateFormError"
            :reset-trigger="checkResetTrigger"
            @create-check="handleCreateGearCheck"
            @import-gear="handleImportGear"
            @toggle-check="handleToggleGearCheck"
            @delete-check="handleDeleteGearCheck"
          />
        </div>
      </div>

      <ShootSessionModal
        v-model="isSessionModalOpen"
        :session="detailState.session"
        @saved="handleSessionSaved"
        @deleted="handleSessionDeleted"
      />
    </template>
  </div>
</template>
