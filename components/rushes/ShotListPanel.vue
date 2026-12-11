<script setup lang="ts">
import { AlertCircle, Clapperboard, Filter, Plus } from 'lucide-vue-next';
import type { ContentItem, ContentItemSummary } from '#shared/types/editorial';
import {
  createShotItemSchema,
  type CreateShotItemInput,
  type ShotCounts,
  type ShotItem,
  type ShotType,
} from '#shared/types/rushes';
import type { ShotUpdateRequest } from '~/components/rushes/ShotItemCard.vue';
import { extractZodFieldErrors } from '~/utils/editorial';
import {
  computePercentage,
  filterShotsForField,
  SHOT_TYPE_OPTIONS,
} from '~/utils/rushes';

interface Props {
  shots: readonly ShotItem[];
  shotCounts: ShotCounts;
  contentOptions: readonly ContentItem[];
  busyShotIds: readonly string[];
  creatingShot?: boolean;
  createFieldErrors?: Record<string, string>;
  createFormError?: string | null;
  resetTrigger?: number;
}

const props = withDefaults(defineProps<Props>(), {
  creatingShot: false,
  createFieldErrors: () => ({}),
  createFormError: null,
  resetTrigger: 0,
});

const onlyPending = defineModel<boolean>('onlyPending', { default: false });

interface Emits {
  (e: 'create-shot', input: CreateShotItemInput): void;
  (e: 'update-shot', payload: ShotUpdateRequest): void;
  (e: 'delete-shot', shotId: string): void;
}

const emit = defineEmits<Emits>();

const mergedContentOptions = computed<ContentItemSummary[]>(() => {
  const options: ContentItemSummary[] = [...props.contentOptions];
  const seen = new Set(options.map((item) => item.id));
  for (const shot of props.shots) {
    if (shot.contentItem && !seen.has(shot.contentItem.id)) {
      seen.add(shot.contentItem.id);
      options.push(shot.contentItem);
    }
  }
  return options;
});

const isAddFormOpen = ref<boolean>(false);

const newShot = reactive<{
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

const localErrors = reactive<{
  description?: string;
  durationSeconds?: string;
  storageRef?: string;
  contentItemId?: string;
}>({});

const remainingCount = computed<number>(() => props.shotCounts.todo + props.shotCounts.retake);
const progressPercent = computed<number>(() =>
  computePercentage(props.shotCounts.shot, props.shotCounts.total),
);
const visibleShots = computed<ShotItem[]>(() =>
  filterShotsForField(props.shots, onlyPending.value),
);

const mergedDescriptionError = computed<string | undefined>(
  () => localErrors.description ?? props.createFieldErrors.description,
);
const mergedDurationError = computed<string | undefined>(
  () => localErrors.durationSeconds ?? props.createFieldErrors.durationSeconds,
);
const mergedStorageError = computed<string | undefined>(
  () => localErrors.storageRef ?? props.createFieldErrors.storageRef,
);
const mergedContentError = computed<string | undefined>(
  () => localErrors.contentItemId ?? props.createFieldErrors.contentItemId,
);

function resetQuickAddForm(): void {
  newShot.description = '';
  newShot.shotType = 'B_ROLL';
  newShot.durationSeconds = '';
  newShot.contentItemId = '';
  newShot.storageRef = '';
  localErrors.description = undefined;
  localErrors.durationSeconds = undefined;
  localErrors.storageRef = undefined;
  localErrors.contentItemId = undefined;
  isAddFormOpen.value = false;
}

watch(
  () => props.resetTrigger,
  (val, oldVal) => {
    if (val !== oldVal) {
      resetQuickAddForm();
    }
  },
);

function clearLocalError(field: 'description' | 'durationSeconds' | 'storageRef' | 'contentItemId'): void {
  localErrors[field] = undefined;
}

function handleCreateSubmit(): void {
  if (props.creatingShot) {
    return;
  }

  localErrors.description = undefined;
  localErrors.durationSeconds = undefined;
  localErrors.storageRef = undefined;
  localErrors.contentItemId = undefined;

  const parsed = createShotItemSchema.safeParse({
    description: newShot.description,
    shotType: newShot.shotType,
    durationSeconds: newShot.durationSeconds,
    contentItemId: newShot.contentItemId,
    storageRef: newShot.storageRef,
    status: 'TODO',
  });

  if (!parsed.success) {
    const map = extractZodFieldErrors(parsed.error);
    localErrors.description = map.description;
    localErrors.durationSeconds = map.durationSeconds;
    localErrors.storageRef = map.storageRef;
    localErrors.contentItemId = map.contentItemId;
    return;
  }

  emit('create-shot', parsed.data);
}
</script>

<template>
  <AppCard padding="md" class="space-y-4">
    <template #header>
      <div class="space-y-2 w-full">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-2">
            <Clapperboard class="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <h2 class="font-display text-base sm:text-lg font-bold text-text-primary">
              Shot List Terrain
            </h2>
          </div>

          <span class="font-mono-num text-sm font-bold text-text-primary">
            {{ shotCounts.shot }} / {{ shotCounts.total }} tournés
          </span>
        </div>

        <div class="h-2 rounded-full bg-surface-elevated overflow-hidden">
          <div
            class="h-full rounded-full bg-success transition-all duration-300"
            :style="{ width: `${progressPercent}%` }"
          />
        </div>

        <div class="flex items-center gap-2 flex-wrap text-xs font-mono-num">
          <AppBadge variant="default" size="sm">{{ shotCounts.todo }} à faire</AppBadge>
          <AppBadge variant="success" size="sm">{{ shotCounts.shot }} tournés</AppBadge>
          <AppBadge v-if="shotCounts.retake > 0" variant="warning" size="sm">
            {{ shotCounts.retake }} à refaire
          </AppBadge>
        </div>
      </div>
    </template>

    <div class="space-y-4">
      <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <button
          type="button"
          :aria-pressed="onlyPending"
          :class="[
            'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            onlyPending
              ? 'bg-primary/15 text-primary border-primary/40'
              : 'bg-surface-elevated text-text-muted border-border hover:text-text-primary',
          ]"
          @click="onlyPending = !onlyPending"
        >
          <Filter class="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>À tourner uniquement</span>
          <span class="font-mono-num text-xs px-1.5 py-0.5 rounded-full bg-surface border border-border">
            {{ remainingCount }}
          </span>
        </button>

        <AppButton
          variant="primary"
          size="md"
          class="sm:ml-auto"
          @click="isAddFormOpen = !isAddFormOpen"
        >
          <template #icon-left>
            <Plus class="w-4 h-4" aria-hidden="true" />
          </template>
          <span>{{ isAddFormOpen ? 'Fermer le formulaire' : 'Ajouter un plan' }}</span>
        </AppButton>
      </div>

      <form
        v-if="isAddFormOpen"
        class="p-4 rounded-xl border border-primary/35 bg-surface-elevated space-y-3"
        novalidate
        @submit.prevent="handleCreateSubmit"
      >
        <div
          v-if="createFormError"
          role="alert"
          class="flex items-start gap-2 p-3 rounded-lg border border-error/40 bg-error/10 text-xs text-error"
        >
          <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{{ createFormError }}</span>
        </div>

        <div class="space-y-1">
          <label for="new-shot-description" class="block text-xs font-medium text-text-primary">
            Description du plan à filmer <span class="text-error">*</span>
          </label>
          <input
            id="new-shot-description"
            v-model="newShot.description"
            type="text"
            maxlength="300"
            placeholder="Ex: Départ starting-blocks slow-mo 120fps de profil"
            :disabled="creatingShot"
            :aria-invalid="mergedDescriptionError ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3.5 py-2 rounded-lg border bg-surface text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
              mergedDescriptionError ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @input="clearLocalError('description')"
          />
          <p v-if="mergedDescriptionError" role="alert" class="text-xs text-error">
            {{ mergedDescriptionError }}
          </p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="space-y-1">
            <label for="new-shot-type" class="block text-xs font-medium text-text-primary">
              Type de plan
            </label>
            <select
              id="new-shot-type"
              v-model="newShot.shotType"
              :disabled="creatingShot"
              class="w-full min-h-[44px] px-3 py-2 rounded-lg border border-border bg-surface text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option v-for="opt in SHOT_TYPE_OPTIONS" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </option>
            </select>
          </div>

          <div class="space-y-1">
            <label for="new-shot-duration" class="block text-xs font-medium text-text-primary">
              Durée estimée (s)
            </label>
            <input
              id="new-shot-duration"
              v-model="newShot.durationSeconds"
              type="number"
              min="1"
              max="3600"
              inputmode="numeric"
              placeholder="15"
              :disabled="creatingShot"
              :aria-invalid="mergedDurationError ? 'true' : undefined"
              :class="[
                'w-full min-h-[44px] px-3 py-2 rounded-lg border bg-surface text-base sm:text-sm font-mono-num text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
                mergedDurationError ? 'border-error focus:ring-error' : 'border-border',
              ]"
              @input="clearLocalError('durationSeconds')"
            />
            <p v-if="mergedDurationError" role="alert" class="text-xs text-error">
              {{ mergedDurationError }}
            </p>
          </div>

          <div class="space-y-1">
            <label for="new-shot-video" class="block text-xs font-medium text-text-primary">
              Vidéo liée (optionnel)
            </label>
            <select
              id="new-shot-video"
              v-model="newShot.contentItemId"
              :disabled="creatingShot"
              :aria-invalid="mergedContentError ? 'true' : undefined"
              class="w-full min-h-[44px] px-3 py-2 rounded-lg border border-border bg-surface text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
              @change="clearLocalError('contentItemId')"
            >
              <option value="">Plan libre (B-roll général)</option>
              <option v-for="video in mergedContentOptions" :key="video.id" :value="video.id">
                {{ video.title }}
              </option>
            </select>
            <p v-if="mergedContentError" role="alert" class="text-xs text-error">
              {{ mergedContentError }}
            </p>
          </div>
        </div>

        <div class="space-y-1">
          <label for="new-shot-ref" class="block text-xs font-medium text-text-primary">
            Référence rush / Carte SD (optionnel)
          </label>
          <input
            id="new-shot-ref"
            v-model="newShot.storageRef"
            type="text"
            maxlength="200"
            placeholder="Ex: Carte A - Clip 012"
            :disabled="creatingShot"
            :aria-invalid="mergedStorageError ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3 py-2 rounded-lg border bg-surface text-base sm:text-sm font-mono text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              mergedStorageError ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @input="clearLocalError('storageRef')"
          />
          <p v-if="mergedStorageError" role="alert" class="text-xs text-error">
            {{ mergedStorageError }}
          </p>
        </div>

        <div class="flex items-center justify-end gap-2 pt-1">
          <AppButton variant="outline" size="md" :disabled="creatingShot" @click="isAddFormOpen = false">
            Annuler
          </AppButton>
          <AppButton type="submit" variant="primary" size="md" :loading="creatingShot">
            Ajouter le plan
          </AppButton>
        </div>
      </form>

      <AppEmptyState
        v-if="shots.length === 0"
        title="Aucun plan dans cette séance"
        description="Ajoutez les plans à filmer sur piste ou studio pour les cocher en direct."
        action-label="Ajouter un premier plan"
        @action="isAddFormOpen = true"
      />

      <AppEmptyState
        v-else-if="visibleShots.length === 0"
        title="Tous les plans sont tournés !"
        description="Il ne reste plus aucun plan à faire ou à refaire pour cette séance."
        action-label="Afficher tous les plans"
        @action="onlyPending = false"
      />

      <div v-else class="space-y-3">
        <ShotItemCard
          v-for="shot in visibleShots"
          :key="shot.id"
          :shot="shot"
          :content-options="mergedContentOptions"
          :busy="busyShotIds.includes(shot.id)"
          @update-shot="emit('update-shot', $event)"
          @delete="emit('delete-shot', $event)"
        />
      </div>
    </div>
  </AppCard>
</template>
