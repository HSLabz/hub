<script setup lang="ts">
import { AlertCircle, Trash2 } from 'lucide-vue-next';
import {
  createPublicationSlotSchema,
  updatePublicationSlotSchema,
  type PublicationPlatform,
  type PublicationSlot,
  type PublicationSlotStatus,
} from '#shared/types/calendar';
import type { ContentItem, ContentItemSummary } from '#shared/types/editorial';
import { ApiClientError, normalizeApiError } from '~/utils/api-error';
import {
  dateKeyToDatetimeLocalInput,
  datetimeLocalInputToIso,
  formatLocalShortDateTime,
  formatUtcShortDateTime,
  isoToDatetimeLocalInput,
  PUBLICATION_PLATFORM_OPTIONS,
  PUBLICATION_SLOT_STATUS_OPTIONS,
  toLocalDateKey,
} from '~/utils/calendar';
import { extractZodFieldErrors } from '~/utils/editorial';

interface Props {
  slotItem?: PublicationSlot | null;
  defaultDateKey?: string | null;
  contentOptions: readonly ContentItem[];
}

const props = withDefaults(defineProps<Props>(), {
  slotItem: null,
  defaultDateKey: null,
});

const open = defineModel<boolean>({ default: false });

interface Emits {
  (e: 'saved', slot: PublicationSlot): void;
  (e: 'deleted', id: string): void;
}

const emit = defineEmits<Emits>();

const { createSlot, updateSlot, deleteSlot } = useCalendar();
const { isPlatformEnabled } = useSocialSettings();
const toast = useToast();

const isSaving = ref<boolean>(false);
const isDeleting = ref<boolean>(false);
const confirmingDelete = ref<boolean>(false);
const formError = ref<string | null>(null);

type SlotFieldName =
  | 'contentItemId'
  | 'platform'
  | 'scheduledAt'
  | 'status'
  | 'caption'
  | 'publishedUrl';

const fieldErrors = reactive<Partial<Record<SlotFieldName, string>>>({});

const form = reactive<{
  contentItemId: string;
  platform: PublicationPlatform;
  scheduledAtLocal: string;
  status: PublicationSlotStatus;
  caption: string;
  publishedUrl: string;
}>({
  contentItemId: '',
  platform: 'INSTAGRAM_REEL',
  scheduledAtLocal: '',
  status: 'PLANNED',
  caption: '',
  publishedUrl: '',
});

const mergedContentOptions = computed<ContentItemSummary[]>(() => {
  const options: ContentItemSummary[] = [...props.contentOptions];
  const linked = props.slotItem?.contentItem;
  if (linked && !options.some((item) => item.id === linked.id)) {
    options.unshift(linked);
  }
  return options;
});

const isEditMode = computed<boolean>(() => Boolean(props.slotItem));
const availablePlatformOptions = computed(() =>
  PUBLICATION_PLATFORM_OPTIONS.filter(
    (opt) =>
      isPlatformEnabled(opt.group) ||
      (isEditMode.value && props.slotItem?.platform === opt.value),
  ).map((opt) => ({
    ...opt,
    isDisabledNetwork: !isPlatformEnabled(opt.group),
  })),
);
const modalTitle = computed<string>(() =>
  isEditMode.value ? 'Modifier le créneau' : 'Planifier un créneau',
);
const modalDescription = computed<string>(() =>
  isEditMode.value
    ? 'Ajustez la plateforme, la date de diffusion ou le statut de publication.'
    : 'Associez une vidéo du pipeline à une date et une plateforme de diffusion.',
);

function clearErrors(): void {
  formError.value = null;
  for (const key of Object.keys(fieldErrors) as SlotFieldName[]) {
    fieldErrors[key] = undefined;
  }
}

function clearFieldError(field: SlotFieldName): void {
  fieldErrors[field] = undefined;
  if (formError.value) {
    formError.value = null;
  }
}

function syncFormFromProps(): void {
  clearErrors();
  confirmingDelete.value = false;

  if (props.slotItem) {
    form.contentItemId = props.slotItem.contentItemId;
    form.platform = props.slotItem.platform;
    form.scheduledAtLocal = isoToDatetimeLocalInput(props.slotItem.scheduledAt);
    form.status = props.slotItem.status;
    form.caption = props.slotItem.caption ?? '';
    form.publishedUrl = props.slotItem.publishedUrl ?? '';
    return;
  }

  const fallbackDateKey = props.defaultDateKey || toLocalDateKey(new Date());
  form.contentItemId = mergedContentOptions.value[0]?.id ?? '';
  form.platform = availablePlatformOptions.value[0]?.value ?? 'INSTAGRAM_REEL';
  form.scheduledAtLocal = dateKeyToDatetimeLocalInput(fallbackDateKey, 18, 0);
  form.status = 'PLANNED';
  form.caption = '';
  form.publishedUrl = '';
}

watch(
  [open, () => props.slotItem, () => props.defaultDateKey],
  ([isOpen]) => {
    if (isOpen) {
      syncFormFromProps();
    }
  },
  { immediate: true },
);

function applyErrorMap(errors: Record<string, string>): void {
  const validKeys: SlotFieldName[] = [
    'contentItemId',
    'platform',
    'scheduledAt',
    'status',
    'caption',
    'publishedUrl',
  ];
  for (const key of validKeys) {
    if (errors[key]) {
      fieldErrors[key] = errors[key];
    }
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

async function handleSubmit(): Promise<void> {
  if (isSaving.value || isDeleting.value) {
    return;
  }

  clearErrors();

  const scheduledAtIso = datetimeLocalInputToIso(form.scheduledAtLocal);
  const payload = {
    contentItemId: form.contentItemId,
    platform: form.platform,
    scheduledAt: scheduledAtIso ?? '',
    status: form.status,
    caption: form.caption,
    publishedUrl: form.publishedUrl,
  };

  if (isEditMode.value && props.slotItem) {
    const parsed = updatePublicationSlotSchema.safeParse(payload);
    if (!parsed.success) {
      applyErrorMap(extractZodFieldErrors(parsed.error));
    }
    if (!form.contentItemId) {
      fieldErrors.contentItemId = 'La vidéo liée est requise';
    }
    if (!form.scheduledAtLocal.trim()) {
      fieldErrors.scheduledAt = 'La date et heure de publication sont requises';
    } else if (!scheduledAtIso) {
      fieldErrors.scheduledAt = 'Format de date invalide';
    }
    if (!parsed.success || !form.contentItemId || !scheduledAtIso) {
      return;
    }

    isSaving.value = true;
    try {
      const updated = await updateSlot(props.slotItem.id, parsed.data);
      toast.success('Créneau de publication mis à jour.');
      emit('saved', updated);
      open.value = false;
    } catch (error: unknown) {
      handleApiMutationError(error);
    } finally {
      isSaving.value = false;
    }
    return;
  }

  const parsed = createPublicationSlotSchema.safeParse(payload);
  if (!parsed.success) {
    applyErrorMap(extractZodFieldErrors(parsed.error));
  }
  if (!form.contentItemId) {
    fieldErrors.contentItemId = 'La vidéo liée est requise';
  }
  if (!form.scheduledAtLocal.trim()) {
    fieldErrors.scheduledAt = 'La date et heure de publication sont requises';
  } else if (!scheduledAtIso) {
    fieldErrors.scheduledAt = 'Format de date invalide';
  }
  if (!parsed.success || !form.contentItemId || !scheduledAtIso) {
    return;
  }

  isSaving.value = true;
  try {
    const created = await createSlot(parsed.data);
    toast.success('Créneau planifié avec succès.');
    emit('saved', created);
    open.value = false;
  } catch (error: unknown) {
    handleApiMutationError(error);
  } finally {
    isSaving.value = false;
  }
}

async function handleConfirmDelete(): Promise<void> {
  if (!props.slotItem || isDeleting.value || isSaving.value) {
    return;
  }

  isDeleting.value = true;
  formError.value = null;
  try {
    await deleteSlot(props.slotItem.id);
    toast.success('Créneau supprimé du planning.');
    emit('deleted', props.slotItem.id);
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
    size="md"
    :persistent="isSaving || isDeleting"
  >
    <form id="publication-slot-form" class="space-y-4" novalidate @submit.prevent="handleSubmit">
      <div
        v-if="formError"
        role="alert"
        class="flex items-start gap-2.5 p-3.5 rounded-lg border border-error/40 bg-error/10 text-sm text-error"
      >
        <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ formError }}</span>
      </div>

      <div
        v-if="!isEditMode && availablePlatformOptions.length === 0"
        class="p-3.5 rounded-lg border border-warning/40 bg-warning/10 text-xs text-warning space-y-2"
      >
        <p class="font-medium">
          Aucun réseau social n’est actuellement activé.
        </p>
        <NuxtLink to="/settings" class="inline-block underline font-semibold" @click="open = false">
          Activer un réseau dans Paramètres
        </NuxtLink>
      </div>

      <div
        v-if="mergedContentOptions.length === 0"
        class="p-3.5 rounded-lg border border-warning/40 bg-warning/10 text-xs text-warning space-y-2"
      >
        <p class="font-medium">
          Aucune vidéo n'est encore disponible dans le pipeline.
        </p>
        <NuxtLink to="/editorial" class="inline-block underline font-semibold" @click="open = false">
          Créer d'abord une vidéo dans le Pipeline
        </NuxtLink>
      </div>

      <div class="space-y-1.5">
        <label for="slot-form-content" class="block text-sm font-medium text-text-primary">
          Vidéo liée <span class="text-error">*</span>
        </label>
        <select
          id="slot-form-content"
          v-model="form.contentItemId"
          :disabled="isSaving || isDeleting || mergedContentOptions.length === 0"
          :aria-invalid="fieldErrors.contentItemId ? 'true' : undefined"
          :aria-describedby="fieldErrors.contentItemId ? 'slot-form-content-error' : undefined"
          :class="[
            'w-full min-h-[44px] px-3 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
            fieldErrors.contentItemId ? 'border-error focus:ring-error' : 'border-border',
          ]"
          @change="clearFieldError('contentItemId')"
        >
          <option value="" disabled>Sélectionnez une vidéo...</option>
          <option v-for="video in mergedContentOptions" :key="video.id" :value="video.id">
            {{ video.title }} ({{ video.format }})
          </option>
        </select>
        <p
          v-if="fieldErrors.contentItemId"
          id="slot-form-content-error"
          role="alert"
          class="text-xs text-error"
        >
          {{ fieldErrors.contentItemId }}
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="space-y-1.5">
          <label for="slot-form-platform" class="block text-sm font-medium text-text-primary">
            Plateforme <span class="text-error">*</span>
          </label>
          <select
            id="slot-form-platform"
            v-model="form.platform"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.platform ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.platform ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @change="clearFieldError('platform')"
          >
            <option
              v-for="opt in availablePlatformOptions"
              :key="opt.value"
              :value="opt.value"
            >
              {{ opt.label }}{{ opt.isDisabledNetwork ? ' (désactivé)' : '' }}
            </option>
          </select>
          <p v-if="fieldErrors.platform" role="alert" class="text-xs text-error">
            {{ fieldErrors.platform }}
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="slot-form-status" class="block text-sm font-medium text-text-primary">
            Statut
          </label>
          <select
            id="slot-form-status"
            v-model="form.status"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.status ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.status ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @change="clearFieldError('status')"
          >
            <option
              v-for="opt in PUBLICATION_SLOT_STATUS_OPTIONS"
              :key="opt.value"
              :value="opt.value"
            >
              {{ opt.label }}
            </option>
          </select>
          <p v-if="fieldErrors.status" role="alert" class="text-xs text-error">
            {{ fieldErrors.status }}
          </p>
        </div>
      </div>

      <div class="space-y-1.5">
        <label for="slot-form-scheduled" class="block text-sm font-medium text-text-primary">
          Date et heure prévues <span class="text-error">*</span>
        </label>
        <input
          id="slot-form-scheduled"
          v-model="form.scheduledAtLocal"
          type="datetime-local"
          :disabled="isSaving || isDeleting"
          :aria-invalid="fieldErrors.scheduledAt ? 'true' : undefined"
          :aria-describedby="fieldErrors.scheduledAt ? 'slot-form-scheduled-error' : undefined"
          :class="[
            'w-full min-w-0 max-w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm font-mono-num text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
            fieldErrors.scheduledAt ? 'border-error focus:ring-error' : 'border-border',
          ]"
          @input="clearFieldError('scheduledAt')"
        />
        <p
          v-if="fieldErrors.scheduledAt"
          id="slot-form-scheduled-error"
          role="alert"
          class="text-xs text-error"
        >
          {{ fieldErrors.scheduledAt }}
        </p>
      </div>

      <div class="space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <label for="slot-form-caption" class="block text-sm font-medium text-text-primary">
            Légende / Description
          </label>
          <span class="text-[11px] text-text-muted font-mono-num">
            {{ form.caption.length }}/2200
          </span>
        </div>
        <textarea
          id="slot-form-caption"
          v-model="form.caption"
          rows="3"
          maxlength="2200"
          placeholder="Texte du post, CTA, hashtags..."
          :disabled="isSaving || isDeleting"
          :aria-invalid="fieldErrors.caption ? 'true' : undefined"
          :class="[
            'w-full px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
            fieldErrors.caption ? 'border-error focus:ring-error' : 'border-border',
          ]"
          @input="clearFieldError('caption')"
        />
        <p v-if="fieldErrors.caption" role="alert" class="text-xs text-error">
          {{ fieldErrors.caption }}
        </p>
      </div>

      <div class="space-y-1.5">
        <label for="slot-form-url" class="block text-sm font-medium text-text-primary">
          Lien de publication (une fois en ligne)
        </label>
        <input
          id="slot-form-url"
          v-model="form.publishedUrl"
          type="url"
          maxlength="500"
          placeholder="https://www.instagram.com/reel/..."
          :disabled="isSaving || isDeleting"
          :aria-invalid="fieldErrors.publishedUrl ? 'true' : undefined"
          :aria-describedby="fieldErrors.publishedUrl ? 'slot-form-url-error' : undefined"
          :class="[
            'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
            fieldErrors.publishedUrl ? 'border-error focus:ring-error' : 'border-border',
          ]"
          @input="clearFieldError('publishedUrl')"
        />
        <p
          v-if="fieldErrors.publishedUrl"
          id="slot-form-url-error"
          role="alert"
          class="text-xs text-error"
        >
          {{ fieldErrors.publishedUrl }}
        </p>
        <p v-if="slotItem?.publishedAt" class="text-xs text-success font-mono-num">
          Publié le :
          <ClientOnly>
            {{ formatLocalShortDateTime(slotItem.publishedAt) }}
            <template #fallback>{{ formatUtcShortDateTime(slotItem.publishedAt) }}</template>
          </ClientOnly>
        </p>
        <p v-else-if="form.status === 'PUBLISHED'" class="text-xs text-text-muted">
          La date de publication (UTC) sera enregistrée automatiquement.
        </p>
      </div>

      <div
        v-if="isEditMode && confirmingDelete"
        role="alert"
        class="p-3.5 rounded-xl border border-error/40 bg-error/10 space-y-3"
      >
        <p class="text-sm font-semibold text-error">
          Supprimer ce créneau du planning ?
        </p>
        <p class="text-xs text-text-muted">
          La vidéo associée dans le pipeline ne sera pas supprimée.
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
            Confirmer
          </AppButton>
        </div>
      </div>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 w-full">
        <div class="w-full sm:w-auto">
          <AppButton
            v-if="isEditMode && !confirmingDelete"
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
            Annuler
          </AppButton>
          <AppButton
            type="submit"
            form="publication-slot-form"
            variant="primary"
            size="md"
            :loading="isSaving"
            :disabled="
              isDeleting ||
              mergedContentOptions.length === 0 ||
              availablePlatformOptions.length === 0
            "
          >
            {{ isEditMode ? 'Enregistrer' : 'Planifier' }}
          </AppButton>
        </div>
      </div>
    </template>
  </AppModal>
</template>
