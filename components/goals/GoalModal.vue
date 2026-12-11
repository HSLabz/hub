<script setup lang="ts">
import { AlertCircle, Info, Trash2 } from 'lucide-vue-next';
import {
  createGoalSchema,
  updateGoalSchema,
  type Goal,
  type GoalMetricType,
  type GoalPlatform,
  type GoalStatus,
} from '#shared/types/goals';
import { ApiClientError, normalizeApiError } from '~/utils/api-error';
import { toLocalDateKey } from '~/utils/calendar';
import { extractZodFieldErrors } from '~/utils/editorial';
import {
  dateInputToUtcIso,
  GOAL_METRIC_TYPE_OPTIONS,
  GOAL_PLATFORM_OPTIONS,
  GOAL_STATUS_OPTIONS,
  isoToDateInput,
} from '~/utils/goals';

interface Props {
  goal?: Goal | null;
}

const props = withDefaults(defineProps<Props>(), {
  goal: null,
});

const open = defineModel<boolean>({ default: false });

interface Emits {
  (e: 'saved', goal: Goal): void;
  (e: 'deleted', id: string): void;
}

const emit = defineEmits<Emits>();

const { createGoal, updateGoal, deleteGoal } = useGoals();
const { isPlatformEnabled, enabledPlatforms } = useSocialSettings();
const toast = useToast();

const isSaving = ref<boolean>(false);
const isDeleting = ref<boolean>(false);
const confirmingDelete = ref<boolean>(false);
const formError = ref<string | null>(null);

type GoalFieldName =
  | 'title'
  | 'platform'
  | 'metricType'
  | 'targetValue'
  | 'currentValue'
  | 'deadline'
  | 'completedAt'
  | 'status';

const fieldErrors = reactive<Partial<Record<GoalFieldName, string>>>({});

const form = reactive<{
  title: string;
  platform: GoalPlatform;
  metricType: GoalMetricType;
  targetValue: string;
  currentValue: string;
  deadlineDate: string;
  completedAtDate: string;
  status: GoalStatus;
}>({
  title: '',
  platform: 'GLOBAL',
  metricType: 'FOLLOWERS',
  targetValue: '5000',
  currentValue: '0',
  deadlineDate: '',
  completedAtDate: '',
  status: 'ACTIVE',
});

const isEditMode = computed<boolean>(() => Boolean(props.goal));
const platformOptions = computed(() =>
  GOAL_PLATFORM_OPTIONS.filter(
    (opt) =>
      opt.value === 'GLOBAL' ||
      isPlatformEnabled(opt.value) ||
      (isEditMode.value && props.goal?.platform === opt.value),
  ).map((opt) => ({
    ...opt,
    isDisabledNetwork: opt.value !== 'GLOBAL' && !isPlatformEnabled(opt.value),
  })),
);
const modalTitle = computed<string>(() =>
  isEditMode.value ? 'Modifier l’objectif' : 'Nouvel objectif du duo',
);
const modalDescription = computed<string>(() =>
  isEditMode.value
    ? 'Ajustez la cible, la date de fin ou le statut de cet objectif.'
    : 'Définissez un jalon followers, une cadence hebdomadaire ou un objectif de vues.',
);

const autoTrackingHint = computed<string | null>(() => {
  if (form.metricType === 'POSTS_PER_WEEK') {
    return 'Calculé automatiquement à partir des créneaux marqués « Publié » sur la semaine UTC en cours.';
  }
  if (form.metricType === 'FOLLOWERS') {
    return 'S’actualise automatiquement dès qu’un relevé est enregistré (sinon utilise la valeur manuelle).';
  }
  if (form.metricType === 'VIEWS' && form.platform !== 'GLOBAL') {
    return 'S’actualise automatiquement à partir des vues mensuelles du dernier relevé de cette plateforme.';
  }
  return null;
});

function clearErrors(): void {
  formError.value = null;
  for (const key of Object.keys(fieldErrors) as GoalFieldName[]) {
    fieldErrors[key] = undefined;
  }
}

function clearFieldError(field: GoalFieldName): void {
  fieldErrors[field] = undefined;
  if (formError.value) {
    formError.value = null;
  }
}

function syncFormFromProps(): void {
  clearErrors();
  confirmingDelete.value = false;

  if (props.goal) {
    form.title = props.goal.title;
    form.platform = props.goal.platform;
    form.metricType = props.goal.metricType;
    form.targetValue = String(props.goal.targetValue);
    form.currentValue = String(props.goal.currentValue);
    form.deadlineDate = isoToDateInput(props.goal.deadline);
    form.completedAtDate = isoToDateInput(props.goal.completedAt);
    form.status = props.goal.status;
    return;
  }

  form.title = '';
  form.platform = enabledPlatforms.value[0] ?? 'GLOBAL';
  form.metricType = 'FOLLOWERS';
  form.targetValue = '5000';
  form.currentValue = '0';
  form.deadlineDate = '';
  form.completedAtDate = '';
  form.status = 'ACTIVE';
}

function handleStatusChange(): void {
  clearFieldError('status');
  if (form.status === 'COMPLETED') {
    if (!form.completedAtDate.trim()) {
      form.completedAtDate = toLocalDateKey(new Date());
    }
    return;
  }
  form.completedAtDate = '';
  clearFieldError('completedAt');
}

watch(
  [open, () => props.goal],
  ([isOpen]) => {
    if (isOpen) {
      syncFormFromProps();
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
  const validKeys: GoalFieldName[] = [
    'title',
    'platform',
    'metricType',
    'targetValue',
    'currentValue',
    'deadline',
    'completedAt',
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

  const targetNum = parseStrictNonNegativeInt(form.targetValue);
  const currentNum =
    form.currentValue.trim() === '' ? 0 : parseStrictNonNegativeInt(form.currentValue);

  let deadlineIso: string | null = null;
  if (form.deadlineDate.trim()) {
    deadlineIso = dateInputToUtcIso(form.deadlineDate);
    if (!deadlineIso) {
      fieldErrors.deadline = 'Format de date invalide';
    }
  }

  let completedAtIso: string | null = null;
  if (form.completedAtDate.trim()) {
    completedAtIso = dateInputToUtcIso(form.completedAtDate);
    if (!completedAtIso) {
      fieldErrors.completedAt = 'Format de date invalide';
    }
  }

  const rawPayload = {
    title: form.title,
    platform: form.platform,
    metricType: form.metricType,
    targetValue: targetNum ?? -1,
    currentValue: currentNum ?? -1,
    deadline: deadlineIso,
    completedAt: completedAtIso,
    status: form.status,
  };

  if (isEditMode.value && props.goal) {
    const parsed = updateGoalSchema.safeParse(rawPayload);
    if (!parsed.success) {
      applyErrorMap(extractZodFieldErrors(parsed.error));
    }
    if (targetNum === null && !fieldErrors.targetValue) {
      fieldErrors.targetValue = "L'objectif cible doit être un entier";
    }
    if (currentNum === null && !fieldErrors.currentValue) {
      fieldErrors.currentValue = 'La valeur actuelle doit être un entier';
    }
    if (
      !parsed.success ||
      targetNum === null ||
      currentNum === null ||
      Boolean(fieldErrors.deadline) ||
      Boolean(fieldErrors.completedAt)
    ) {
      return;
    }

    isSaving.value = true;
    try {
      const updated = await updateGoal(props.goal.id, parsed.data);
      toast.success('Objectif mis à jour.');
      emit('saved', updated);
      open.value = false;
    } catch (error: unknown) {
      handleApiMutationError(error);
    } finally {
      isSaving.value = false;
    }
    return;
  }

  const parsed = createGoalSchema.safeParse(rawPayload);
  if (!parsed.success) {
    applyErrorMap(extractZodFieldErrors(parsed.error));
  }
  if (targetNum === null && !fieldErrors.targetValue) {
    fieldErrors.targetValue = "L'objectif cible doit être un entier";
  }
  if (currentNum === null && !fieldErrors.currentValue) {
    fieldErrors.currentValue = 'La valeur actuelle doit être un entier';
  }
  if (
    !parsed.success ||
    targetNum === null ||
    currentNum === null ||
    Boolean(fieldErrors.deadline) ||
    Boolean(fieldErrors.completedAt)
  ) {
    return;
  }

  isSaving.value = true;
  try {
    const created = await createGoal(parsed.data);
    toast.success('Objectif créé avec succès.');
    emit('saved', created);
    open.value = false;
  } catch (error: unknown) {
    handleApiMutationError(error);
  } finally {
    isSaving.value = false;
  }
}

async function handleConfirmDelete(): Promise<void> {
  if (!props.goal || isDeleting.value || isSaving.value) {
    return;
  }

  isDeleting.value = true;
  formError.value = null;
  try {
    await deleteGoal(props.goal.id);
    toast.success('Objectif supprimé.');
    emit('deleted', props.goal.id);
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
    <form id="goal-form" class="space-y-4" novalidate @submit.prevent="handleSubmit">
      <div
        v-if="formError"
        role="alert"
        class="flex items-start gap-2.5 p-3.5 rounded-lg border border-error/40 bg-error/10 text-sm text-error"
      >
        <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ formError }}</span>
      </div>

      <div class="space-y-1.5">
        <label for="goal-form-title" class="block text-sm font-medium text-text-primary">
          Titre de l’objectif <span class="text-error">*</span>
        </label>
        <input
          id="goal-form-title"
          v-model="form.title"
          type="text"
          maxlength="160"
          placeholder="Ex : Cap 5 000 abonnés Instagram"
          :disabled="isSaving || isDeleting"
          :aria-invalid="fieldErrors.title ? 'true' : undefined"
          :aria-describedby="fieldErrors.title ? 'goal-form-title-error' : undefined"
          :class="[
            'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
            fieldErrors.title ? 'border-error focus:ring-error' : 'border-border',
          ]"
          @input="clearFieldError('title')"
        />
        <p
          v-if="fieldErrors.title"
          id="goal-form-title-error"
          role="alert"
          class="text-xs text-error"
        >
          {{ fieldErrors.title }}
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="space-y-1.5">
          <label for="goal-form-platform" class="block text-sm font-medium text-text-primary">
            Plateforme
          </label>
          <select
            id="goal-form-platform"
            v-model="form.platform"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.platform ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.platform ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @change="clearFieldError('platform')"
          >
            <option v-for="opt in platformOptions" :key="opt.value" :value="opt.value">
              {{ opt.label }}{{ opt.isDisabledNetwork ? ' (désactivé)' : '' }}
            </option>
          </select>
          <p v-if="fieldErrors.platform" role="alert" class="text-xs text-error">
            {{ fieldErrors.platform }}
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="goal-form-metric" class="block text-sm font-medium text-text-primary">
            Type de métrique
          </label>
          <select
            id="goal-form-metric"
            v-model="form.metricType"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.metricType ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.metricType ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @change="clearFieldError('metricType')"
          >
            <option v-for="opt in GOAL_METRIC_TYPE_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
          <p v-if="fieldErrors.metricType" role="alert" class="text-xs text-error">
            {{ fieldErrors.metricType }}
          </p>
        </div>
      </div>

      <div
        v-if="autoTrackingHint"
        class="flex items-start gap-2 p-3 rounded-lg border border-border bg-surface-elevated text-xs text-text-primary"
      >
        <Info class="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ autoTrackingHint }}</span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="space-y-1.5">
          <label for="goal-form-target" class="block text-sm font-medium text-text-primary">
            Cible à atteindre <span class="text-error">*</span>
          </label>
          <input
            id="goal-form-target"
            v-model="form.targetValue"
            type="number"
            min="1"
            step="1"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.targetValue ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm font-mono-num text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.targetValue ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @input="clearFieldError('targetValue')"
          />
          <p v-if="fieldErrors.targetValue" role="alert" class="text-xs text-error">
            {{ fieldErrors.targetValue }}
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="goal-form-current" class="block text-sm font-medium text-text-primary">
            Valeur manuelle de départ
          </label>
          <input
            id="goal-form-current"
            v-model="form.currentValue"
            type="number"
            min="0"
            step="1"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.currentValue ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm font-mono-num text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.currentValue ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @input="clearFieldError('currentValue')"
          />
          <p v-if="fieldErrors.currentValue" role="alert" class="text-xs text-error">
            {{ fieldErrors.currentValue }}
          </p>
        </div>
      </div>

      <div class="space-y-1.5">
        <label for="goal-form-status" class="block text-sm font-medium text-text-primary">
          Statut
        </label>
        <select
          id="goal-form-status"
          v-model="form.status"
          :disabled="isSaving || isDeleting"
          :aria-invalid="fieldErrors.status ? 'true' : undefined"
          :class="[
            'w-full min-h-[44px] px-3 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
            fieldErrors.status ? 'border-error focus:ring-error' : 'border-border',
          ]"
          @change="handleStatusChange"
        >
          <option v-for="opt in GOAL_STATUS_OPTIONS" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>
        <p v-if="fieldErrors.status" role="alert" class="text-xs text-error">
          {{ fieldErrors.status }}
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="space-y-1.5 min-w-0">
          <label for="goal-form-deadline" class="block text-sm font-medium text-text-primary">
            Date de fin prévue (optionnelle)
          </label>
          <input
            id="goal-form-deadline"
            v-model="form.deadlineDate"
            type="date"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.deadline ? 'true' : undefined"
            :aria-describedby="fieldErrors.deadline ? 'goal-form-deadline-error' : undefined"
            :class="[
              'w-full min-w-0 max-w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm font-mono-num text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.deadline ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @input="clearFieldError('deadline')"
          />
          <p
            v-if="fieldErrors.deadline"
            id="goal-form-deadline-error"
            role="alert"
            class="text-xs text-error"
          >
            {{ fieldErrors.deadline }}
          </p>
        </div>

        <div class="space-y-1.5 min-w-0">
          <label for="goal-form-completed-at" class="block text-sm font-medium text-text-primary">
            Date de réalisation (optionnelle)
          </label>
          <input
            id="goal-form-completed-at"
            v-model="form.completedAtDate"
            type="date"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.completedAt ? 'true' : undefined"
            :aria-describedby="fieldErrors.completedAt ? 'goal-form-completed-at-error' : undefined"
            :class="[
              'w-full min-w-0 max-w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm font-mono-num text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.completedAt ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @input="clearFieldError('completedAt')"
          />
          <p
            v-if="fieldErrors.completedAt"
            id="goal-form-completed-at-error"
            role="alert"
            class="text-xs text-error"
          >
            {{ fieldErrors.completedAt }}
          </p>
        </div>
      </div>

      <div
        v-if="isEditMode && confirmingDelete"
        role="alert"
        class="p-3.5 rounded-xl border border-error/40 bg-error/10 space-y-3"
      >
        <p class="text-sm font-semibold text-error">
          Supprimer définitivement cet objectif ?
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
            form="goal-form"
            variant="primary"
            size="md"
            class="w-full sm:w-auto"
            :loading="isSaving"
            :disabled="isDeleting"
          >
            {{ isEditMode ? 'Enregistrer' : 'Créer l’objectif' }}
          </AppButton>
        </div>
      </div>
    </template>
  </AppModal>
</template>
