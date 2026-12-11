<script setup lang="ts">
import {
  AlertCircle,
  Calendar,
  Check,
  Clapperboard,
  ExternalLink,
  Trash2,
} from 'lucide-vue-next';
import type { UserSummary } from '#shared/types/auth';
import {
  createContentItemSchema,
  updateContentItemSchema,
  type ContentFormat,
  type ContentItem,
  type ContentItemDetail,
  type ContentPillar,
  type ContentPriority,
  type ContentStatus,
} from '#shared/types/editorial';
import type { MetricPlatform } from '#shared/types/goals';
import { ApiClientError, normalizeApiError } from '~/utils/api-error';
import { formatLocalShortDateTime, formatUtcShortDateTime, getPlatformMeta, getSlotStatusMeta } from '~/utils/calendar';
import {
  CONTENT_FORMAT_OPTIONS,
  CONTENT_PILLAR_OPTIONS,
  CONTENT_PRIORITY_OPTIONS,
  CONTENT_STATUS_OPTIONS,
  extractZodFieldErrors,
} from '~/utils/editorial';
import { METRIC_PLATFORM_OPTIONS } from '~/utils/goals';
import { getShootSessionStatusMeta, getShotStatusMeta, getShotTypeMeta } from '~/utils/rushes';

interface Props {
  itemId?: string | null;
  defaultStatus?: ContentStatus;
  users: readonly UserSummary[];
}

const props = withDefaults(defineProps<Props>(), {
  itemId: null,
  defaultStatus: 'IDEA',
});

const open = defineModel<boolean>({ default: false });

interface Emits {
  (e: 'saved', item: ContentItem): void;
  (e: 'deleted', id: string): void;
}

const emit = defineEmits<Emits>();

const { fetchDetail, createItem, updateItem, deleteItem } = useEditorial();
const { isPlatformEnabled, getPlatformColor, fetchSocialSettings, initialized: socialSettingsInitialized } =
  useSocialSettings();
const toast = useToast();

type DetailLoadState = 'idle' | 'loading' | 'error' | 'ready';

const detailState = ref<DetailLoadState>('idle');
const detailError = ref<string>('');
const detailData = ref<ContentItemDetail | null>(null);

const isSaving = ref<boolean>(false);
const isDeleting = ref<boolean>(false);
const confirmingDelete = ref<boolean>(false);
const formError = ref<string | null>(null);

const form = reactive<{
  title: string;
  pillar: ContentPillar;
  format: ContentFormat;
  status: ContentStatus;
  priority: ContentPriority;
  targetPlatforms: MetricPlatform[];
  hook: string;
  scriptNotes: string;
  rushLink: string;
  assigneeId: string;
}>({
  title: '',
  pillar: 'ATHLETICS',
  format: 'SHORT',
  status: 'IDEA',
  priority: 'MEDIUM',
  targetPlatforms: [],
  hook: '',
  scriptNotes: '',
  rushLink: '',
  assigneeId: '',
});

type EditorialFieldName =
  | 'title'
  | 'pillar'
  | 'format'
  | 'status'
  | 'priority'
  | 'targetPlatforms'
  | 'hook'
  | 'scriptNotes'
  | 'rushLink'
  | 'assigneeId';

const availableTargetPlatforms = computed(() =>
  METRIC_PLATFORM_OPTIONS.filter(
    (opt) => isPlatformEnabled(opt.value) || form.targetPlatforms.includes(opt.value),
  ),
);

function isTargetPlatformSelected(platform: MetricPlatform): boolean {
  return form.targetPlatforms.includes(platform);
}

function toggleTargetPlatform(platform: MetricPlatform): void {
  clearFieldError('targetPlatforms');
  if (isTargetPlatformSelected(platform)) {
    form.targetPlatforms = form.targetPlatforms.filter((item) => item !== platform);
    return;
  }
  form.targetPlatforms = [...form.targetPlatforms, platform];
}

const fieldErrors = reactive<Partial<Record<EditorialFieldName, string>>>({});

const isEditMode = computed<boolean>(() => Boolean(props.itemId));
const modalTitle = computed<string>(() =>
  isEditMode.value ? 'Fiche Vidéo' : 'Nouvelle vidéo dans le pipeline',
);
const modalDescription = computed<string>(() =>
  isEditMode.value
    ? 'Modifiez les détails de production et consultez les créneaux et rushs liés.'
    : 'Ajoutez une idée ou un tournage à orchestrer avec le duo.',
);

function clearErrors(): void {
  formError.value = null;
  for (const key of Object.keys(fieldErrors) as EditorialFieldName[]) {
    fieldErrors[key] = undefined;
  }
}

function clearFieldError(field: EditorialFieldName): void {
  fieldErrors[field] = undefined;
  if (formError.value) {
    formError.value = null;
  }
}

let detailRequestToken = 0;

function resetFormForCreate(): void {
  detailRequestToken += 1;
  detailData.value = null;
  detailState.value = 'ready';
  detailError.value = '';
  confirmingDelete.value = false;
  clearErrors();

  form.title = '';
  form.pillar = 'ATHLETICS';
  form.format = 'SHORT';
  form.status = props.defaultStatus ?? 'IDEA';
  form.priority = 'MEDIUM';
  form.targetPlatforms = [];
  form.hook = '';
  form.scriptNotes = '';
  form.rushLink = '';
  form.assigneeId = '';
}

function populateFormFromDetail(detail: ContentItemDetail): void {
  form.title = detail.title;
  form.pillar = detail.pillar;
  form.format = detail.format;
  form.status = detail.status;
  form.priority = detail.priority;
  form.targetPlatforms = [...detail.targetPlatforms];
  form.hook = detail.hook ?? '';
  form.scriptNotes = detail.scriptNotes ?? '';
  form.rushLink = detail.rushLink ?? '';
  form.assigneeId = detail.assigneeId ?? '';
}

async function loadDetail(): Promise<void> {
  const targetId = props.itemId;
  if (!targetId) {
    resetFormForCreate();
    return;
  }

  const currentToken = ++detailRequestToken;
  detailState.value = 'loading';
  detailError.value = '';
  confirmingDelete.value = false;
  clearErrors();

  try {
    const detail = await fetchDetail(targetId);
    if (currentToken !== detailRequestToken || !open.value || props.itemId !== targetId) {
      return;
    }
    detailData.value = detail;
    populateFormFromDetail(detail);
    detailState.value = 'ready';
  } catch (error: unknown) {
    if (currentToken !== detailRequestToken || !open.value || props.itemId !== targetId) {
      return;
    }
    const normalized = normalizeApiError(error);
    detailError.value = normalized.message;
    detailState.value = 'error';
  }
}

watch(
  [open, () => props.itemId],
  ([isOpen]) => {
    if (!isOpen) {
      detailRequestToken += 1;
      return;
    }
    if (!socialSettingsInitialized.value) {
      void fetchSocialSettings().catch(() => {});
    }
    if (props.itemId) {
      void loadDetail();
    } else {
      resetFormForCreate();
    }
  },
  { immediate: true },
);

function applyErrorMap(errors: Record<string, string>): void {
  const validKeys: EditorialFieldName[] = [
    'title',
    'pillar',
    'format',
    'status',
    'priority',
    'targetPlatforms',
    'hook',
    'scriptNotes',
    'rushLink',
    'assigneeId',
  ];
  for (const key of validKeys) {
    if (errors[key]) {
      fieldErrors[key] = errors[key];
    }
  }
}

async function handleSubmit(): Promise<void> {
  if (isSaving.value || isDeleting.value) {
    return;
  }

  clearErrors();

  const rawPayload = {
    title: form.title,
    pillar: form.pillar,
    format: form.format,
    status: form.status,
    priority: form.priority,
    targetPlatforms: [...form.targetPlatforms],
    hook: form.hook,
    scriptNotes: form.scriptNotes,
    rushLink: form.rushLink,
    assigneeId: form.assigneeId,
  };

  if (isEditMode.value && props.itemId) {
    const parsed = updateContentItemSchema.safeParse(rawPayload);
    if (!parsed.success) {
      applyErrorMap(extractZodFieldErrors(parsed.error));
      return;
    }

    isSaving.value = true;
    try {
      const updated = await updateItem(props.itemId, parsed.data);
      toast.success('Fiche vidéo mise à jour.');
      emit('saved', updated);
      open.value = false;
    } catch (error: unknown) {
      handleApiMutationError(error);
    } finally {
      isSaving.value = false;
    }
    return;
  }

  const parsed = createContentItemSchema.safeParse(rawPayload);
  if (!parsed.success) {
    applyErrorMap(extractZodFieldErrors(parsed.error));
    return;
  }

  isSaving.value = true;
  try {
    const created = await createItem(parsed.data);
    toast.success('Vidéo ajoutée au pipeline.');
    emit('saved', created);
    open.value = false;
  } catch (error: unknown) {
    handleApiMutationError(error);
  } finally {
    isSaving.value = false;
  }
}

function handleApiMutationError(error: unknown): void {
  if (error instanceof ApiClientError && error.code === 'VALIDATION_ERROR') {
    applyErrorMap(error.fieldErrors);
    if (Object.keys(error.fieldErrors).length === 0) {
      formError.value = error.message;
    }
    return;
  }
  formError.value = normalizeApiError(error).message;
}

async function handleConfirmDelete(): Promise<void> {
  if (!props.itemId || isDeleting.value || isSaving.value) {
    return;
  }

  isDeleting.value = true;
  formError.value = null;
  try {
    await deleteItem(props.itemId);
    toast.success('Vidéo supprimée du pipeline.');
    emit('deleted', props.itemId);
    open.value = false;
  } catch (error: unknown) {
    formError.value = normalizeApiError(error).message;
  } finally {
    isDeleting.value = false;
  }
}
</script>

<template>
  <AppModal
    v-model="open"
    :title="modalTitle"
    :description="modalDescription"
    size="lg"
    :persistent="isSaving || isDeleting"
  >
    <div v-if="detailState === 'loading'" class="space-y-4 py-2">
      <AppSkeleton variant="rect" height="44px" />
      <div class="grid grid-cols-2 gap-3">
        <AppSkeleton variant="rect" height="44px" />
        <AppSkeleton variant="rect" height="44px" />
      </div>
      <AppSkeleton variant="rect" height="96px" />
    </div>

    <AppErrorState
      v-else-if="detailState === 'error'"
      title="Impossible de charger cette vidéo"
      :message="detailError"
      @retry="loadDetail"
    />

    <form v-else id="editorial-item-form" class="space-y-5" novalidate @submit.prevent="handleSubmit">
      <div
        v-if="formError"
        role="alert"
        class="flex items-start gap-2.5 p-3.5 rounded-lg border border-error/40 bg-error/10 text-sm text-error"
      >
        <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ formError }}</span>
      </div>

      <div class="space-y-1.5">
        <label for="editorial-form-title" class="block text-sm font-medium text-text-primary">
          Titre de la vidéo <span class="text-error">*</span>
        </label>
        <input
          id="editorial-form-title"
          v-model="form.title"
          type="text"
          maxlength="160"
          placeholder="Ex: Sub 2'45 au 1000m : mon bloc VMA décortiqué"
          :aria-invalid="fieldErrors.title ? 'true' : undefined"
          :aria-describedby="fieldErrors.title ? 'editorial-form-title-error' : undefined"
          :disabled="isSaving || isDeleting"
          :class="[
            'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
            fieldErrors.title ? 'border-error focus:ring-error' : 'border-border',
          ]"
          @input="clearFieldError('title')"
        />
        <p
          v-if="fieldErrors.title"
          id="editorial-form-title-error"
          role="alert"
          class="text-xs text-error"
        >
          {{ fieldErrors.title }}
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="space-y-1.5">
          <label for="editorial-form-pillar" class="block text-sm font-medium text-text-primary">
            Pilier éditorial
          </label>
          <select
            id="editorial-form-pillar"
            v-model="form.pillar"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.pillar ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.pillar ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @change="clearFieldError('pillar')"
          >
            <option v-for="opt in CONTENT_PILLAR_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
          <p v-if="fieldErrors.pillar" role="alert" class="text-xs text-error">
            {{ fieldErrors.pillar }}
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="editorial-form-format" class="block text-sm font-medium text-text-primary">
            Format
          </label>
          <select
            id="editorial-form-format"
            v-model="form.format"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.format ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.format ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @change="clearFieldError('format')"
          >
            <option v-for="opt in CONTENT_FORMAT_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
          <p v-if="fieldErrors.format" role="alert" class="text-xs text-error">
            {{ fieldErrors.format }}
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="editorial-form-status" class="block text-sm font-medium text-text-primary">
            Statut pipeline
          </label>
          <select
            id="editorial-form-status"
            v-model="form.status"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.status ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.status ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @change="clearFieldError('status')"
          >
            <option v-for="opt in CONTENT_STATUS_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
          <p v-if="fieldErrors.status" role="alert" class="text-xs text-error">
            {{ fieldErrors.status }}
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="editorial-form-priority" class="block text-sm font-medium text-text-primary">
            Priorité
          </label>
          <select
            id="editorial-form-priority"
            v-model="form.priority"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.priority ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.priority ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @change="clearFieldError('priority')"
          >
            <option v-for="opt in CONTENT_PRIORITY_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
          <p v-if="fieldErrors.priority" role="alert" class="text-xs text-error">
            {{ fieldErrors.priority }}
          </p>
        </div>
      </div>

      <div class="space-y-2">
        <span class="block text-sm font-medium text-text-primary">
          Réseaux cibles
        </span>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Réseaux cibles de la vidéo">
          <button
            v-for="platform in availableTargetPlatforms"
            :key="platform.value"
            type="button"
            role="checkbox"
            :aria-checked="isTargetPlatformSelected(platform.value) ? 'true' : 'false'"
            :disabled="isSaving || isDeleting"
            :class="[
              'inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50',
              isTargetPlatformSelected(platform.value)
                ? 'border-primary/50 bg-primary/10 text-text-primary'
                : 'border-border bg-surface-elevated text-text-muted hover:text-text-primary',
            ]"
            @click="toggleTargetPlatform(platform.value)"
          >
            <span
              :class="[
                'inline-flex items-center justify-center w-4 h-4 rounded border transition-colors shrink-0',
                isTargetPlatformSelected(platform.value)
                  ? 'bg-primary border-primary text-white'
                  : 'border-border bg-surface',
              ]"
              aria-hidden="true"
            >
              <Check v-if="isTargetPlatformSelected(platform.value)" class="w-3 h-3" />
            </span>
            <span
              class="w-2 h-2 rounded-full shrink-0"
              :style="{ backgroundColor: getPlatformColor(platform.value) }"
              aria-hidden="true"
            />
            <span>{{ platform.label }}</span>
          </button>
        </div>
        <p v-if="fieldErrors.targetPlatforms" role="alert" class="text-xs text-error">
          {{ fieldErrors.targetPlatforms }}
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="space-y-1.5">
          <label for="editorial-form-assignee" class="block text-sm font-medium text-text-primary">
            Assigné au duo
          </label>
          <select
            id="editorial-form-assignee"
            v-model="form.assigneeId"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.assigneeId ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.assigneeId ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @change="clearFieldError('assigneeId')"
          >
            <option value="">Non assigné</option>
            <option v-for="member in users" :key="member.id" :value="member.id">
              {{ member.name }}
            </option>
          </select>
          <p v-if="fieldErrors.assigneeId" role="alert" class="text-xs text-error">
            {{ fieldErrors.assigneeId }}
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="editorial-form-rushlink" class="block text-sm font-medium text-text-primary">
            Lien rushs externe (Drive / Frame.io)
          </label>
          <input
            id="editorial-form-rushlink"
            v-model="form.rushLink"
            type="url"
            maxlength="500"
            placeholder="https://drive.google.com/..."
            :aria-invalid="fieldErrors.rushLink ? 'true' : undefined"
            :aria-describedby="fieldErrors.rushLink ? 'editorial-form-rushlink-error' : undefined"
            :disabled="isSaving || isDeleting"
            :class="[
              'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.rushLink ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @input="clearFieldError('rushLink')"
          />
          <p
            v-if="fieldErrors.rushLink"
            id="editorial-form-rushlink-error"
            role="alert"
            class="text-xs text-error"
          >
            {{ fieldErrors.rushLink }}
          </p>
        </div>
      </div>

      <div class="space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <label for="editorial-form-hook" class="block text-sm font-medium text-text-primary">
            Accroche (Hook 3 premières secondes)
          </label>
          <span class="text-[11px] text-text-muted font-mono-num">
            {{ form.hook.length }}/280
          </span>
        </div>
        <input
          id="editorial-form-hook"
          v-model="form.hook"
          type="text"
          maxlength="280"
          placeholder="Ex: Tu perds déjà 2 dixièmes avant le coup de pistolet..."
          :aria-invalid="fieldErrors.hook ? 'true' : undefined"
          :aria-describedby="fieldErrors.hook ? 'editorial-form-hook-error' : undefined"
          :disabled="isSaving || isDeleting"
          :class="[
            'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
            fieldErrors.hook ? 'border-error focus:ring-error' : 'border-border',
          ]"
          @input="clearFieldError('hook')"
        />
        <p
          v-if="fieldErrors.hook"
          id="editorial-form-hook-error"
          role="alert"
          class="text-xs text-error"
        >
          {{ fieldErrors.hook }}
        </p>
      </div>

      <div class="space-y-1.5">
        <label for="editorial-form-notes" class="block text-sm font-medium text-text-primary">
          Notes &amp; déroulé du script
        </label>
        <textarea
          id="editorial-form-notes"
          v-model="form.scriptNotes"
          rows="4"
          maxlength="10000"
          placeholder="Structure des plans, points clés à aborder, rythme de montage..."
          :aria-invalid="fieldErrors.scriptNotes ? 'true' : undefined"
          :aria-describedby="fieldErrors.scriptNotes ? 'editorial-form-notes-error' : undefined"
          :disabled="isSaving || isDeleting"
          :class="[
            'w-full px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
            fieldErrors.scriptNotes ? 'border-error focus:ring-error' : 'border-border',
          ]"
          @input="clearFieldError('scriptNotes')"
        />
        <p
          v-if="fieldErrors.scriptNotes"
          id="editorial-form-notes-error"
          role="alert"
          class="text-xs text-error"
        >
          {{ fieldErrors.scriptNotes }}
        </p>
      </div>

      <div v-if="isEditMode && detailData" class="pt-4 border-t border-border space-y-4">
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-semibold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
              <Calendar class="w-3.5 h-3.5" aria-hidden="true" />
              <span>Créneaux de publication liés</span>
            </h3>
            <span class="text-xs font-mono-num text-text-muted">
              {{ detailData.publicationSlots.length }}
            </span>
          </div>

          <div
            v-if="detailData.publicationSlots.length === 0"
            class="text-xs text-text-muted px-3 py-2.5 rounded-lg bg-surface-elevated/60 border border-border"
          >
            Aucun créneau planifié pour cette vidéo.
          </div>

          <ul v-else class="space-y-2">
            <li
              v-for="slot in detailData.publicationSlots"
              :key="slot.id"
              class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-surface-elevated border border-border text-xs min-w-0"
            >
              <div class="flex items-center gap-2 min-w-0 flex-wrap">
                <AppBadge :variant="getPlatformMeta(slot.platform).badgeVariant" size="sm" dot>
                  {{ getPlatformMeta(slot.platform).label }}
                </AppBadge>
                <span class="font-mono-num text-text-primary">
                  <ClientOnly>
                    {{ formatLocalShortDateTime(slot.scheduledAt) }}
                    <template #fallback>{{ formatUtcShortDateTime(slot.scheduledAt) }}</template>
                  </ClientOnly>
                </span>
              </div>
              <div class="flex items-center gap-2 shrink-0 flex-wrap">
                <AppBadge :variant="getSlotStatusMeta(slot.status).badgeVariant" size="sm">
                  {{ getSlotStatusMeta(slot.status).label }}
                </AppBadge>
                <a
                  v-if="slot.publishedUrl"
                  :href="slot.publishedUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Voir la publication en ligne"
                  class="inline-flex items-center justify-center w-8 h-8 rounded-md text-primary hover:bg-surface"
                >
                  <ExternalLink class="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </li>
          </ul>
        </div>

        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-semibold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
              <Clapperboard class="w-3.5 h-3.5" aria-hidden="true" />
              <span>Plans de tournage liés</span>
            </h3>
            <span class="text-xs font-mono-num text-text-muted">
              {{ detailData.linkedShots.length }}
            </span>
          </div>

          <div
            v-if="detailData.linkedShots.length === 0"
            class="text-xs text-text-muted px-3 py-2.5 rounded-lg bg-surface-elevated/60 border border-border"
          >
            Aucun plan de tournage associé dans les séances.
          </div>

          <ul v-else class="space-y-2">
            <li
              v-for="shot in detailData.linkedShots"
              :key="shot.id"
              class="px-3 py-2.5 rounded-lg bg-surface-elevated border border-border text-xs space-y-1.5 min-w-0"
            >
              <div class="flex items-center justify-between gap-2 flex-wrap min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap min-w-0">
                  <AppBadge :variant="getShotTypeMeta(shot.shotType).badgeVariant" size="sm">
                    {{ getShotTypeMeta(shot.shotType).label }}
                  </AppBadge>
                  <AppBadge :variant="getShotStatusMeta(shot.status).badgeVariant" size="sm">
                    {{ getShotStatusMeta(shot.status).label }}
                  </AppBadge>
                </div>
                <NuxtLink
                  :to="`/rushes/${shot.shootSessionId}`"
                  class="inline-flex flex-wrap items-center gap-1 font-medium text-primary hover:underline min-w-0 max-w-full"
                  @click="open = false"
                >
                  <span class="break-words">{{ shot.shootSessionTitle }}</span>
                  <AppBadge
                    :variant="getShootSessionStatusMeta(shot.shootSessionStatus).badgeVariant"
                    size="sm"
                  >
                    {{ getShootSessionStatusMeta(shot.shootSessionStatus).label }}
                  </AppBadge>
                </NuxtLink>
              </div>
              <p class="text-text-primary break-words">{{ shot.description }}</p>
            </li>
          </ul>
        </div>
      </div>

      <div
        v-if="isEditMode && confirmingDelete"
        role="alert"
        class="p-3.5 rounded-xl border border-error/40 bg-error/10 space-y-3"
      >
        <p class="text-sm font-semibold text-error">
          Confirmer la suppression définitive ?
        </p>
        <p class="text-xs text-text-muted">
          Cette vidéo et ses créneaux de publication associés seront supprimés. Les plans de tournage
          liés seront conservés comme plans libres.
        </p>
        <div class="flex items-center justify-end gap-2">
          <AppButton
            variant="outline"
            size="sm"
            :disabled="isDeleting"
            @click="confirmingDelete = false"
          >
            Annuler
          </AppButton>
          <AppButton
            variant="danger"
            size="sm"
            :loading="isDeleting"
            @click="handleConfirmDelete"
          >
            Supprimer définitivement
          </AppButton>
        </div>
      </div>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 w-full">
        <div class="w-full sm:w-auto">
          <AppButton
            v-if="isEditMode && detailState === 'ready' && !confirmingDelete"
            variant="danger"
            size="md"
            class="w-full sm:w-auto"
            :disabled="isSaving || isDeleting"
            @click="confirmingDelete = true"
          >
            <template #icon-left>
              <Trash2 class="w-4 h-4" aria-hidden="true" />
            </template>
            <span>Supprimer</span>
          </AppButton>
        </div>

        <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          <AppButton
            variant="outline"
            size="md"
            :disabled="isSaving || isDeleting"
            @click="open = false"
          >
            Fermer
          </AppButton>
          <AppButton
            v-if="detailState === 'ready'"
            type="submit"
            form="editorial-item-form"
            variant="primary"
            size="md"
            :loading="isSaving"
            :disabled="isDeleting"
          >
            {{ isEditMode ? 'Enregistrer' : 'Créer la vidéo' }}
          </AppButton>
        </div>
      </div>
    </template>
  </AppModal>
</template>
