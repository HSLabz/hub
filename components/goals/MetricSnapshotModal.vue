<script setup lang="ts">
import { AlertCircle } from 'lucide-vue-next';
import {
  createMetricSnapshotSchema,
  type MetricPlatform,
  type MetricSnapshot,
} from '#shared/types/goals';
import { ApiClientError, normalizeApiError } from '~/utils/api-error';
import {
  datetimeLocalInputToIso,
  isoToDatetimeLocalInput,
} from '~/utils/calendar';
import { extractZodFieldErrors } from '~/utils/editorial';
import { METRIC_PLATFORM_OPTIONS } from '~/utils/goals';

interface Props {
  defaultPlatform?: MetricPlatform;
}

const props = withDefaults(defineProps<Props>(), {
  defaultPlatform: 'INSTAGRAM',
});

const open = defineModel<boolean>({ default: false });

interface Emits {
  (e: 'saved', snapshot: MetricSnapshot): void;
}

const emit = defineEmits<Emits>();

const { createSnapshot } = useGoals();
const { isPlatformEnabled, enabledPlatforms } = useSocialSettings();
const toast = useToast();

const availablePlatformOptions = computed(() =>
  METRIC_PLATFORM_OPTIONS.filter((opt) => isPlatformEnabled(opt.value)),
);

const isSaving = ref<boolean>(false);
const formError = ref<string | null>(null);

type SnapshotFieldName =
  | 'platform'
  | 'recordedAt'
  | 'followersCount'
  | 'monthlyViews'
  | 'notes';

const fieldErrors = reactive<Partial<Record<SnapshotFieldName, string>>>({});

const form = reactive<{
  platform: MetricPlatform;
  recordedAtLocal: string;
  followersCount: string;
  monthlyViews: string;
  notes: string;
}>({
  platform: 'INSTAGRAM',
  recordedAtLocal: '',
  followersCount: '',
  monthlyViews: '',
  notes: '',
});

function clearErrors(): void {
  formError.value = null;
  for (const key of Object.keys(fieldErrors) as SnapshotFieldName[]) {
    fieldErrors[key] = undefined;
  }
}

function clearFieldError(field: SnapshotFieldName): void {
  fieldErrors[field] = undefined;
  if (formError.value) {
    formError.value = null;
  }
}

function syncForm(): void {
  clearErrors();
  form.platform = isPlatformEnabled(props.defaultPlatform)
    ? props.defaultPlatform
    : (enabledPlatforms.value[0] ?? props.defaultPlatform);
  form.recordedAtLocal = isoToDatetimeLocalInput(new Date().toISOString());
  form.followersCount = '';
  form.monthlyViews = '';
  form.notes = '';
}

watch(
  [open, () => props.defaultPlatform],
  ([isOpen]) => {
    if (isOpen) {
      syncForm();
    }
  },
  { immediate: true },
);

function parseStrictNonNegativeInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function applyErrorMap(errors: Record<string, string>): void {
  const validKeys: SnapshotFieldName[] = [
    'platform',
    'recordedAt',
    'followersCount',
    'monthlyViews',
    'notes',
  ];
  for (const key of validKeys) {
    if (errors[key]) {
      fieldErrors[key] = errors[key];
    }
  }
}

async function handleSubmit(): Promise<void> {
  if (isSaving.value) {
    return;
  }

  clearErrors();

  const recordedAtIso = form.recordedAtLocal.trim()
    ? datetimeLocalInputToIso(form.recordedAtLocal)
    : undefined;
  if (form.recordedAtLocal.trim() && !recordedAtIso) {
    fieldErrors.recordedAt = 'Format de date invalide';
  }

  const followersNum = parseStrictNonNegativeInt(form.followersCount);
  const viewsTrimmed = form.monthlyViews.trim();
  const viewsNum =
    viewsTrimmed === '' ? null : parseStrictNonNegativeInt(viewsTrimmed);

  const rawPayload = {
    platform: form.platform,
    recordedAt: recordedAtIso ?? undefined,
    followersCount: followersNum ?? -1,
    monthlyViews: viewsTrimmed === '' ? null : (viewsNum ?? -1),
    notes: form.notes,
  };

  const parsed = createMetricSnapshotSchema.safeParse(rawPayload);
  if (!parsed.success) {
    applyErrorMap(extractZodFieldErrors(parsed.error));
  }
  if (followersNum === null && !fieldErrors.followersCount) {
    fieldErrors.followersCount = 'Le nombre d’abonnés doit être un entier positif ou nul';
  }
  if (viewsTrimmed !== '' && viewsNum === null && !fieldErrors.monthlyViews) {
    fieldErrors.monthlyViews = 'Les vues mensuelles doivent être un entier positif ou nul';
  }

  if (
    !parsed.success ||
    followersNum === null ||
    (viewsTrimmed !== '' && viewsNum === null) ||
    Boolean(fieldErrors.recordedAt)
  ) {
    return;
  }

  isSaving.value = true;
  try {
    const created = await createSnapshot(parsed.data);
    toast.success('Relevé enregistré avec succès.');
    emit('saved', created);
    open.value = false;
  } catch (error: unknown) {
    if (error instanceof ApiClientError && error.code === 'VALIDATION_ERROR') {
      applyErrorMap(error.fieldErrors);
      if (Object.keys(error.fieldErrors).length === 0) {
        formError.value = error.message;
      }
    } else {
      formError.value = normalizeApiError(error).message;
    }
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <AppModal
    v-model="open"
    title="Nouveau relevé de métriques"
    description="Saisissez vos compteurs actuels sur Instagram, TikTok ou YouTube pour suivre la courbe."
    size="md"
    :persistent="isSaving"
  >
    <form id="metric-snapshot-form" class="space-y-4" novalidate @submit.prevent="handleSubmit">
      <div
        v-if="availablePlatformOptions.length === 0"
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
        v-if="formError"
        role="alert"
        class="flex items-start gap-2.5 p-3.5 rounded-lg border border-error/40 bg-error/10 text-sm text-error"
      >
        <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ formError }}</span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="space-y-1.5">
          <label for="snapshot-form-platform" class="block text-sm font-medium text-text-primary">
            Plateforme <span class="text-error">*</span>
          </label>
          <select
            id="snapshot-form-platform"
            v-model="form.platform"
            :disabled="isSaving"
            :aria-invalid="fieldErrors.platform ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.platform ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @change="clearFieldError('platform')"
          >
            <option v-for="opt in availablePlatformOptions" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
          <p v-if="fieldErrors.platform" role="alert" class="text-xs text-error">
            {{ fieldErrors.platform }}
          </p>
        </div>

        <div class="space-y-1.5 min-w-0">
          <label for="snapshot-form-date" class="block text-sm font-medium text-text-primary">
            Date &amp; heure du relevé
          </label>
          <input
            id="snapshot-form-date"
            v-model="form.recordedAtLocal"
            type="datetime-local"
            :disabled="isSaving"
            :aria-invalid="fieldErrors.recordedAt ? 'true' : undefined"
            :class="[
              'w-full min-w-0 max-w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm font-mono-num text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.recordedAt ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @input="clearFieldError('recordedAt')"
          />
          <p v-if="fieldErrors.recordedAt" role="alert" class="text-xs text-error">
            {{ fieldErrors.recordedAt }}
          </p>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="space-y-1.5">
          <label for="snapshot-form-followers" class="block text-sm font-medium text-text-primary">
            Abonnés actuels <span class="text-error">*</span>
          </label>
          <input
            id="snapshot-form-followers"
            v-model="form.followersCount"
            type="number"
            min="0"
            step="1"
            placeholder="Ex : 3850"
            :disabled="isSaving"
            :aria-invalid="fieldErrors.followersCount ? 'true' : undefined"
            :aria-describedby="fieldErrors.followersCount ? 'snapshot-form-followers-error' : undefined"
            :class="[
              'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm font-mono-num text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.followersCount ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @input="clearFieldError('followersCount')"
          />
          <p
            v-if="fieldErrors.followersCount"
            id="snapshot-form-followers-error"
            role="alert"
            class="text-xs text-error"
          >
            {{ fieldErrors.followersCount }}
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="snapshot-form-views" class="block text-sm font-medium text-text-primary">
            Vues mensuelles (optionnel)
          </label>
          <input
            id="snapshot-form-views"
            v-model="form.monthlyViews"
            type="number"
            min="0"
            step="1"
            placeholder="Ex : 65000"
            :disabled="isSaving"
            :aria-invalid="fieldErrors.monthlyViews ? 'true' : undefined"
            :aria-describedby="fieldErrors.monthlyViews ? 'snapshot-form-views-error' : undefined"
            :class="[
              'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm font-mono-num text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.monthlyViews ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @input="clearFieldError('monthlyViews')"
          />
          <p
            v-if="fieldErrors.monthlyViews"
            id="snapshot-form-views-error"
            role="alert"
            class="text-xs text-error"
          >
            {{ fieldErrors.monthlyViews }}
          </p>
        </div>
      </div>

      <div class="space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <label for="snapshot-form-notes" class="block text-sm font-medium text-text-primary">
            Notes (optionnel)
          </label>
          <span class="text-[11px] text-text-muted font-mono-num">{{ form.notes.length }}/500</span>
        </div>
        <textarea
          id="snapshot-form-notes"
          v-model="form.notes"
          rows="2"
          maxlength="500"
          placeholder="Ex : Pic suite au Reel VMA 10x400m"
          :disabled="isSaving"
          :aria-invalid="fieldErrors.notes ? 'true' : undefined"
          :class="[
            'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
            fieldErrors.notes ? 'border-error focus:ring-error' : 'border-border',
          ]"
          @input="clearFieldError('notes')"
        />
        <p v-if="fieldErrors.notes" role="alert" class="text-xs text-error">
          {{ fieldErrors.notes }}
        </p>
      </div>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 w-full">
        <AppButton
          variant="outline"
          size="md"
          class="w-full sm:w-auto"
          :disabled="isSaving"
          @click="open = false"
        >
          Annuler
        </AppButton>
        <AppButton
          type="submit"
          form="metric-snapshot-form"
          variant="primary"
          size="md"
          class="w-full sm:w-auto"
          :loading="isSaving"
          :disabled="availablePlatformOptions.length === 0"
        >
          Enregistrer le relevé
        </AppButton>
      </div>
    </template>
  </AppModal>
</template>
