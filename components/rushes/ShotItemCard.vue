<script setup lang="ts">
import { AlertCircle, Check, Clock, Film, FolderOpen, Pencil, RotateCcw, Trash2, X } from 'lucide-vue-next';
import type { ContentItemSummary } from '#shared/types/editorial';
import {
  updateShotItemSchema,
  type ShotItem,
  type ShotStatus,
  type ShotType,
  type UpdateShotItemInput,
} from '#shared/types/rushes';
import { extractZodFieldErrors } from '~/utils/editorial';
import {
  formatDurationSeconds,
  getShotTypeMeta,
  SHOT_STATUS_OPTIONS,
  SHOT_TYPE_OPTIONS,
} from '~/utils/rushes';

interface Props {
  shot: ShotItem;
  contentOptions: readonly ContentItemSummary[];
  busy?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  busy: false,
});

export interface ShotUpdateRequest {
  shotId: string;
  patch: UpdateShotItemInput;
  onSuccess?: () => void;
  onError?: (message: string) => void;
}

interface Emits {
  (e: 'update-shot', payload: ShotUpdateRequest): void;
  (e: 'delete', shotId: string): void;
}

const emit = defineEmits<Emits>();

const isEditing = ref<boolean>(false);
const confirmingDelete = ref<boolean>(false);
const editFormError = ref<string | null>(null);

const editForm = reactive<{
  description: string;
  shotType: ShotType;
  durationSeconds: string;
  contentItemId: string;
  storageRef: string;
}>({
  description: '',
  shotType: 'B_ROLL',
  durationSeconds: '',
  contentItemId: '',
  storageRef: '',
});

const editErrors = reactive<{
  description?: string;
  durationSeconds?: string;
  storageRef?: string;
}>({});

const shotTypeMeta = computed(() => getShotTypeMeta(props.shot.shotType));

const mergedContentOptions = computed<ContentItemSummary[]>(() => {
  const options: ContentItemSummary[] = [...props.contentOptions];
  const linked = props.shot.contentItem;
  if (linked && !options.some((item) => item.id === linked.id)) {
    options.unshift(linked);
  }
  return options;
});

function openEdit(): void {
  editFormError.value = null;
  editErrors.description = undefined;
  editErrors.durationSeconds = undefined;
  editErrors.storageRef = undefined;
  confirmingDelete.value = false;

  editForm.description = props.shot.description;
  editForm.shotType = props.shot.shotType;
  editForm.durationSeconds =
    props.shot.durationSeconds !== null ? String(props.shot.durationSeconds) : '';
  editForm.contentItemId = props.shot.contentItemId ?? '';
  editForm.storageRef = props.shot.storageRef ?? '';
  isEditing.value = true;
}

function handleStatusTap(nextStatus: ShotStatus): void {
  if (props.busy || props.shot.status === nextStatus) {
    return;
  }
  emit('update-shot', {
    shotId: props.shot.id,
    patch: { status: nextStatus },
  });
}

function submitEdit(): void {
  if (props.busy) {
    return;
  }
  editFormError.value = null;
  editErrors.description = undefined;
  editErrors.durationSeconds = undefined;
  editErrors.storageRef = undefined;

  const parsed = updateShotItemSchema.safeParse({
    description: editForm.description,
    shotType: editForm.shotType,
    durationSeconds: editForm.durationSeconds,
    contentItemId: editForm.contentItemId,
    storageRef: editForm.storageRef,
  });

  if (!parsed.success) {
    const map = extractZodFieldErrors(parsed.error);
    editErrors.description = map.description;
    editErrors.durationSeconds = map.durationSeconds;
    editErrors.storageRef = map.storageRef;
    return;
  }

  emit('update-shot', {
    shotId: props.shot.id,
    patch: parsed.data,
    onSuccess: () => {
      isEditing.value = false;
      editFormError.value = null;
    },
    onError: (message: string) => {
      editFormError.value = message;
    },
  });
}
</script>

<template>
  <article
    :class="[
      'min-w-0 overflow-hidden rounded-xl border p-4 space-y-3.5 transition-colors',
      shot.status === 'SHOT'
        ? 'border-success/35 bg-surface/85'
        : shot.status === 'RETAKE'
          ? 'border-warning/45 bg-warning/5'
          : 'border-border bg-surface',
      busy ? 'opacity-70' : '',
    ]"
  >
    <div class="flex items-start justify-between gap-2 min-w-0">
      <div class="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
        <AppBadge :variant="shotTypeMeta.badgeVariant" size="sm">
          {{ shotTypeMeta.label }}
        </AppBadge>
        <AppBadge v-if="shot.durationSeconds" variant="default" size="sm">
          <Clock class="w-3 h-3 shrink-0" aria-hidden="true" />
          <span class="font-mono-num">{{ formatDurationSeconds(shot.durationSeconds) }}</span>
        </AppBadge>
        <AppBadge v-if="shot.contentItem" variant="default" size="sm">
          <Film class="w-3 h-3 shrink-0" aria-hidden="true" />
          <span class="truncate max-w-[140px] sm:max-w-[180px]">{{ shot.contentItem.title }}</span>
        </AppBadge>
        <AppBadge v-else variant="default" size="sm">
          Plan libre
        </AppBadge>
      </div>

      <div class="flex items-center gap-1 shrink-0">
        <button
          type="button"
          :disabled="busy"
          :aria-label="`Modifier le plan : ${shot.description}`"
          class="inline-flex items-center justify-center w-11 h-11 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          @click="isEditing ? (isEditing = false) : openEdit()"
        >
          <X v-if="isEditing" class="w-4 h-4" aria-hidden="true" />
          <Pencil v-else class="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          :disabled="busy"
          :aria-label="`Supprimer le plan : ${shot.description}`"
          class="inline-flex items-center justify-center w-11 h-11 rounded-lg text-text-muted hover:text-error hover:bg-error/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
          @click="confirmingDelete = !confirmingDelete"
        >
          <Trash2 class="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>

    <div v-if="!isEditing" class="space-y-2 min-w-0">
      <p class="text-sm sm:text-base font-medium text-text-primary leading-snug break-words">
        {{ shot.description }}
      </p>

      <p
        v-if="shot.storageRef"
        class="inline-flex items-center gap-1.5 max-w-full px-2.5 py-1 rounded-md bg-surface-elevated border border-border text-xs font-mono text-text-muted"
      >
        <FolderOpen class="w-3.5 h-3.5 text-text-muted shrink-0" aria-hidden="true" />
        <span class="min-w-0 break-words">{{ shot.storageRef }}</span>
      </p>
    </div>

    <form v-else class="space-y-3 p-3 rounded-lg bg-surface-elevated border border-border" novalidate @submit.prevent="submitEdit">
      <div
        v-if="editFormError"
        role="alert"
        class="flex items-start gap-2 p-2.5 rounded-lg border border-error/40 bg-error/10 text-xs text-error"
      >
        <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ editFormError }}</span>
      </div>

      <div class="space-y-1">
        <label :for="`shot-edit-desc-${shot.id}`" class="block text-xs font-medium text-text-primary">
          Description du plan
        </label>
        <input
          :id="`shot-edit-desc-${shot.id}`"
          v-model="editForm.description"
          type="text"
          maxlength="300"
          :disabled="busy"
          :class="[
            'w-full min-h-[44px] px-3 py-2 rounded-lg border bg-surface text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
            editErrors.description ? 'border-error' : 'border-border',
          ]"
        />
        <p v-if="editErrors.description" role="alert" class="text-xs text-error">
          {{ editErrors.description }}
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div class="space-y-1">
          <label :for="`shot-edit-type-${shot.id}`" class="block text-xs font-medium text-text-primary">
            Type de plan
          </label>
          <select
            :id="`shot-edit-type-${shot.id}`"
            v-model="editForm.shotType"
            :disabled="busy"
            class="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-border bg-surface text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option v-for="opt in SHOT_TYPE_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
        </div>

        <div class="space-y-1">
          <label :for="`shot-edit-dur-${shot.id}`" class="block text-xs font-medium text-text-primary">
            Durée (sec)
          </label>
          <input
            :id="`shot-edit-dur-${shot.id}`"
            v-model="editForm.durationSeconds"
            type="number"
            min="1"
            max="3600"
            inputmode="numeric"
            placeholder="15"
            :disabled="busy"
            :class="[
              'w-full min-h-[44px] px-3 py-2 rounded-lg border bg-surface text-base sm:text-sm font-mono-num text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              editErrors.durationSeconds ? 'border-error' : 'border-border',
            ]"
          />
          <p v-if="editErrors.durationSeconds" role="alert" class="text-xs text-error">
            {{ editErrors.durationSeconds }}
          </p>
        </div>

        <div class="space-y-1">
          <label :for="`shot-edit-video-${shot.id}`" class="block text-xs font-medium text-text-primary">
            Vidéo liée
          </label>
          <select
            :id="`shot-edit-video-${shot.id}`"
            v-model="editForm.contentItemId"
            :disabled="busy"
            class="w-full min-h-[44px] px-2.5 py-2 rounded-lg border border-border bg-surface text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">Plan libre</option>
            <option v-for="video in mergedContentOptions" :key="video.id" :value="video.id">
              {{ video.title }}
            </option>
          </select>
        </div>
      </div>

      <div class="space-y-1">
        <label :for="`shot-edit-ref-${shot.id}`" class="block text-xs font-medium text-text-primary">
          Référence rush / carte SD
        </label>
        <input
          :id="`shot-edit-ref-${shot.id}`"
          v-model="editForm.storageRef"
          type="text"
          maxlength="200"
          placeholder="Ex: Carte A - Clip 004"
          :disabled="busy"
          :class="[
            'w-full min-h-[44px] px-3 py-2 rounded-lg border bg-surface text-base sm:text-sm font-mono text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
            editErrors.storageRef ? 'border-error' : 'border-border',
          ]"
        />
        <p v-if="editErrors.storageRef" role="alert" class="text-xs text-error">
          {{ editErrors.storageRef }}
        </p>
      </div>

      <div class="flex items-center justify-end gap-2">
        <AppButton variant="outline" size="sm" :disabled="busy" @click="isEditing = false">
          Annuler
        </AppButton>
        <AppButton type="submit" variant="primary" size="sm" :loading="busy">
          Enregistrer
        </AppButton>
      </div>
    </form>

    <div
      v-if="confirmingDelete"
      role="alert"
      class="flex items-center justify-between gap-3 p-3 rounded-lg border border-error/40 bg-error/10 text-xs"
    >
      <span class="font-medium text-error">Supprimer ce plan ?</span>
      <div class="flex items-center gap-2 shrink-0">
        <AppButton variant="outline" size="sm" @click="confirmingDelete = false">
          Non
        </AppButton>
        <AppButton variant="danger" size="sm" :loading="busy" @click="emit('delete', shot.id)">
          Supprimer
        </AppButton>
      </div>
    </div>

    <div
      role="group"
      :aria-label="`Statut du plan : ${shot.description}`"
      class="grid grid-cols-3 gap-2 pt-1"
    >
      <button
        v-for="opt in SHOT_STATUS_OPTIONS"
        :key="opt.value"
        type="button"
        :disabled="busy"
        :aria-pressed="shot.status === opt.value"
        :class="[
          'inline-flex items-center justify-center gap-1 sm:gap-1.5 min-w-0 min-h-[44px] px-1 sm:px-2.5 py-2 rounded-lg border text-[11px] sm:text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50',
          shot.status === opt.value ? opt.activeButtonClass : opt.buttonClass,
        ]"
        @click="handleStatusTap(opt.value)"
      >
        <Check v-if="opt.value === 'SHOT'" class="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
        <RotateCcw v-else-if="opt.value === 'RETAKE'" class="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
        <span>{{ opt.label }}</span>
      </button>
    </div>
  </article>
</template>
