<script setup lang="ts">
import { AlertCircle, Trash2 } from 'lucide-vue-next';
import {
  createShootSessionSchema,
  updateShootSessionSchema,
  type ShootSession,
  type ShootSessionDetail,
  type ShootSessionStatus,
} from '#shared/types/rushes';
import { ApiClientError, normalizeApiError } from '~/utils/api-error';
import {
  dateKeyToDatetimeLocalInput,
  datetimeLocalInputToIso,
  isoToDatetimeLocalInput,
  toLocalDateKey,
} from '~/utils/calendar';
import { extractZodFieldErrors } from '~/utils/editorial';
import { SHOOT_SESSION_STATUS_OPTIONS } from '~/utils/rushes';

interface Props {
  session?: ShootSession | null;
}

const props = withDefaults(defineProps<Props>(), {
  session: null,
});

const open = defineModel<boolean>({ default: false });

interface Emits {
  (e: 'saved', session: ShootSessionDetail): void;
  (e: 'deleted', id: string): void;
}

const emit = defineEmits<Emits>();

const { createSession, updateSession, deleteSession } = useRushes();
const toast = useToast();

const isSaving = ref<boolean>(false);
const isDeleting = ref<boolean>(false);
const confirmingDelete = ref<boolean>(false);
const formError = ref<string | null>(null);

type SessionFieldName = 'title' | 'scheduledAt' | 'location' | 'weatherNotes' | 'status';

const fieldErrors = reactive<Partial<Record<SessionFieldName, string>>>({});

const form = reactive<{
  title: string;
  scheduledAtLocal: string;
  location: string;
  weatherNotes: string;
  status: ShootSessionStatus;
}>({
  title: '',
  scheduledAtLocal: '',
  location: '',
  weatherNotes: '',
  status: 'PLANNED',
});

const isEditMode = computed<boolean>(() => Boolean(props.session));
const modalTitle = computed<string>(() =>
  isEditMode.value ? 'Modifier la séance de tournage' : 'Nouvelle séance de tournage',
);
const modalDescription = computed<string>(() =>
  isEditMode.value
    ? 'Mettez à jour les informations logistiques et le statut de la séance.'
    : 'Planifiez une session piste, salle ou studio pour préparer vos plans et votre matériel.',
);

function clearErrors(): void {
  formError.value = null;
  for (const key of Object.keys(fieldErrors) as SessionFieldName[]) {
    fieldErrors[key] = undefined;
  }
}

function clearFieldError(field: SessionFieldName): void {
  fieldErrors[field] = undefined;
  if (formError.value) {
    formError.value = null;
  }
}

function syncFormFromProps(): void {
  clearErrors();
  confirmingDelete.value = false;

  if (props.session) {
    form.title = props.session.title;
    form.scheduledAtLocal = isoToDatetimeLocalInput(props.session.scheduledAt);
    form.location = props.session.location ?? '';
    form.weatherNotes = props.session.weatherNotes ?? '';
    form.status = props.session.status;
    return;
  }

  form.title = '';
  form.scheduledAtLocal = dateKeyToDatetimeLocalInput(toLocalDateKey(new Date()), 17, 30);
  form.location = '';
  form.weatherNotes = '';
  form.status = 'PLANNED';
}

watch(
  [open, () => props.session],
  ([isOpen]) => {
    if (isOpen) {
      syncFormFromProps();
    }
  },
  { immediate: true },
);

function applyErrorMap(errors: Record<string, string>): void {
  const validKeys: SessionFieldName[] = [
    'title',
    'scheduledAt',
    'location',
    'weatherNotes',
    'status',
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
  const rawPayload = {
    title: form.title,
    scheduledAt: scheduledAtIso ?? '',
    location: form.location,
    weatherNotes: form.weatherNotes,
    status: form.status,
  };

  if (isEditMode.value && props.session) {
    const parsed = updateShootSessionSchema.safeParse(rawPayload);
    if (!parsed.success) {
      applyErrorMap(extractZodFieldErrors(parsed.error));
    }
    if (!form.scheduledAtLocal.trim()) {
      fieldErrors.scheduledAt = 'La date et heure de la séance sont requises';
    } else if (!scheduledAtIso) {
      fieldErrors.scheduledAt = 'Format de date invalide';
    }
    if (!parsed.success || !scheduledAtIso) {
      return;
    }

    isSaving.value = true;
    try {
      const updated = await updateSession(props.session.id, parsed.data);
      toast.success('Séance de tournage mise à jour.');
      emit('saved', updated);
      open.value = false;
    } catch (error: unknown) {
      handleApiMutationError(error);
    } finally {
      isSaving.value = false;
    }
    return;
  }

  const parsed = createShootSessionSchema.safeParse(rawPayload);
  if (!parsed.success) {
    applyErrorMap(extractZodFieldErrors(parsed.error));
  }
  if (!form.scheduledAtLocal.trim()) {
    fieldErrors.scheduledAt = 'La date et heure de la séance sont requises';
  } else if (!scheduledAtIso) {
    fieldErrors.scheduledAt = 'Format de date invalide';
  }
  if (!parsed.success || !scheduledAtIso) {
    return;
  }

  isSaving.value = true;
  try {
    const created = await createSession(parsed.data);
    toast.success('Séance de tournage créée.');
    emit('saved', created);
    open.value = false;
  } catch (error: unknown) {
    handleApiMutationError(error);
  } finally {
    isSaving.value = false;
  }
}

async function handleConfirmDelete(): Promise<void> {
  if (!props.session || isDeleting.value || isSaving.value) {
    return;
  }

  isDeleting.value = true;
  formError.value = null;
  try {
    await deleteSession(props.session.id);
    toast.success('Séance de tournage supprimée.');
    emit('deleted', props.session.id);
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
    <form id="shoot-session-form" class="space-y-4" novalidate @submit.prevent="handleSubmit">
      <div
        v-if="formError"
        role="alert"
        class="flex items-start gap-2.5 p-3.5 rounded-lg border border-error/40 bg-error/10 text-sm text-error"
      >
        <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ formError }}</span>
      </div>

      <div class="space-y-1.5">
        <label for="session-form-title" class="block text-sm font-medium text-text-primary">
          Titre de la séance <span class="text-error">*</span>
        </label>
        <input
          id="session-form-title"
          v-model="form.title"
          type="text"
          maxlength="160"
          placeholder="Ex: Séance VMA 10x400m + plans sprint"
          :disabled="isSaving || isDeleting"
          :aria-invalid="fieldErrors.title ? 'true' : undefined"
          :aria-describedby="fieldErrors.title ? 'session-form-title-error' : undefined"
          :class="[
            'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
            fieldErrors.title ? 'border-error focus:ring-error' : 'border-border',
          ]"
          @input="clearFieldError('title')"
        />
        <p
          v-if="fieldErrors.title"
          id="session-form-title-error"
          role="alert"
          class="text-xs text-error"
        >
          {{ fieldErrors.title }}
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="space-y-1.5 min-w-0">
          <label for="session-form-scheduled" class="block text-sm font-medium text-text-primary">
            Date &amp; heure <span class="text-error">*</span>
          </label>
          <input
            id="session-form-scheduled"
            v-model="form.scheduledAtLocal"
            type="datetime-local"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.scheduledAt ? 'true' : undefined"
            :aria-describedby="fieldErrors.scheduledAt ? 'session-form-scheduled-error' : undefined"
            :class="[
              'w-full min-w-0 max-w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm font-mono-num text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.scheduledAt ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @input="clearFieldError('scheduledAt')"
          />
          <p
            v-if="fieldErrors.scheduledAt"
            id="session-form-scheduled-error"
            role="alert"
            class="text-xs text-error"
          >
            {{ fieldErrors.scheduledAt }}
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="session-form-status" class="block text-sm font-medium text-text-primary">
            Statut
          </label>
          <select
            id="session-form-status"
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
              v-for="opt in SHOOT_SESSION_STATUS_OPTIONS"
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
        <label for="session-form-location" class="block text-sm font-medium text-text-primary">
          Lieu (stade, salle, extérieur)
        </label>
        <input
          id="session-form-location"
          v-model="form.location"
          type="text"
          maxlength="160"
          placeholder="Ex: Stade Charléty - Piste"
          :disabled="isSaving || isDeleting"
          :aria-invalid="fieldErrors.location ? 'true' : undefined"
          :class="[
            'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
            fieldErrors.location ? 'border-error focus:ring-error' : 'border-border',
          ]"
          @input="clearFieldError('location')"
        />
        <p v-if="fieldErrors.location" role="alert" class="text-xs text-error">
          {{ fieldErrors.location }}
        </p>
      </div>

      <div class="space-y-1.5">
        <label for="session-form-weather" class="block text-sm font-medium text-text-primary">
          Météo &amp; notes terrain
        </label>
        <textarea
          id="session-form-weather"
          v-model="form.weatherNotes"
          rows="3"
          maxlength="500"
          placeholder="Ex: Golden hour, vent de face ligne droite, prévoir trépied lesté"
          :disabled="isSaving || isDeleting"
          :aria-invalid="fieldErrors.weatherNotes ? 'true' : undefined"
          :class="[
            'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
            fieldErrors.weatherNotes ? 'border-error focus:ring-error' : 'border-border',
          ]"
          @input="clearFieldError('weatherNotes')"
        />
        <p v-if="fieldErrors.weatherNotes" role="alert" class="text-xs text-error">
          {{ fieldErrors.weatherNotes }}
        </p>
      </div>

      <div
        v-if="isEditMode && confirmingDelete"
        role="alert"
        class="p-3.5 rounded-xl border border-error/40 bg-error/10 space-y-3"
      >
        <p class="text-sm font-semibold text-error">
          Supprimer cette séance et tous ses plans/check-list ?
        </p>
        <p class="text-xs text-text-muted">
          Les vidéos du pipeline associées ne seront pas supprimées.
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
        <div class="flex items-center">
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

        <div class="flex flex-col-reverse sm:flex-row sm:items-center gap-2.5">
          <AppButton
            variant="outline"
            size="md"
            class="w-full sm:w-auto"
            :disabled="isSaving || isDeleting"
            @click="open = false"
          >
            Annuler
          </AppButton>
          <AppButton
            type="submit"
            form="shoot-session-form"
            variant="primary"
            size="md"
            class="w-full sm:w-auto"
            :loading="isSaving"
            :disabled="isDeleting"
          >
            {{ isEditMode ? 'Enregistrer' : 'Créer la séance' }}
          </AppButton>
        </div>
      </div>
    </template>
  </AppModal>
</template>
