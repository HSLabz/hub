<script setup lang="ts">
import { AlertCircle, Trash2 } from 'lucide-vue-next';
import type { UserSummary } from '#shared/types/auth';
import {
  createGearItemSchema,
  updateGearItemSchema,
  type GearCategory,
  type GearItem,
  type GearShareMode,
  type GearStatus,
} from '#shared/types/gear';
import { ApiClientError, normalizeApiError } from '~/utils/api-error';
import { extractZodFieldErrors } from '~/utils/editorial';
import {
  centsToEuroInputString,
  computePayerSharePreview,
  formatCentsToEur,
  GEAR_CATEGORY_OPTIONS,
  GEAR_SHARE_MODE_OPTIONS,
  GEAR_STATUS_OPTIONS,
  parseEuroInputToCents,
} from '~/utils/gear';
import { dateInputToUtcIso, isoToDateInput } from '~/utils/goals';

interface Props {
  item?: GearItem | null;
  initialStatusOverride?: GearStatus | null;
  users: readonly UserSummary[];
}

const props = withDefaults(defineProps<Props>(), {
  item: null,
  initialStatusOverride: null,
});

const open = defineModel<boolean>({ default: false });

interface Emits {
  (e: 'saved', item: GearItem): void;
  (e: 'deleted', id: string): void;
}

const emit = defineEmits<Emits>();

const { createItem, updateItem, deleteItem } = useGear();
const toast = useToast();

const isSaving = ref<boolean>(false);
const isDeleting = ref<boolean>(false);
const confirmingDelete = ref<boolean>(false);
const formError = ref<string | null>(null);

type GearFieldName =
  | 'name'
  | 'category'
  | 'status'
  | 'priceCents'
  | 'purchaseUrl'
  | 'purchasedAt'
  | 'paidByUserId'
  | 'shareMode'
  | 'payerSharePercent'
  | 'notes';

const fieldErrors = reactive<Partial<Record<GearFieldName, string>>>({});

const form = reactive<{
  name: string;
  category: GearCategory;
  status: GearStatus;
  priceInput: string;
  purchaseUrl: string;
  purchasedAtDate: string;
  paidByUserId: string;
  shareMode: GearShareMode;
  payerSharePercentInput: string;
  notes: string;
}>({
  name: '',
  category: 'CAMERA',
  status: 'WISHLIST',
  priceInput: '0,00',
  purchaseUrl: '',
  purchasedAtDate: '',
  paidByUserId: '',
  shareMode: 'SPLIT_50_50',
  payerSharePercentInput: '50',
  notes: '',
});

const isEditMode = computed<boolean>(() => Boolean(props.item));
const modalTitle = computed<string>(() =>
  isEditMode.value ? 'Modifier l’équipement' : 'Nouvel équipement',
);
const modalDescription = computed<string>(() =>
  isEditMode.value
    ? 'Ajustez le statut, le prix ou le partage financier entre co-fondateurs.'
    : 'Ajoutez du matériel à acheter (Wishlist) ou déjà possédé pour équilibrer les comptes.',
);

const parsedPriceCents = computed<number | null>(() => parseEuroInputToCents(form.priceInput));

const parsedCustomPercent = computed<number | null>(() => {
  const trimmed = String(form.payerSharePercentInput).trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
});

const sharePreview = computed(() =>
  computePayerSharePreview(
    parsedPriceCents.value ?? 0,
    form.shareMode,
    parsedCustomPercent.value ?? 0,
  ),
);

function clearErrors(): void {
  formError.value = null;
  for (const key of Object.keys(fieldErrors) as GearFieldName[]) {
    fieldErrors[key] = undefined;
  }
}

function clearFieldError(field: GearFieldName): void {
  fieldErrors[field] = undefined;
  if (formError.value) {
    formError.value = null;
  }
}

function handleShareModeChange(mode: GearShareMode): void {
  form.shareMode = mode;
  clearFieldError('shareMode');
  clearFieldError('payerSharePercent');
  if (mode === 'SPLIT_50_50') {
    form.payerSharePercentInput = '50';
  } else if (mode === 'PERSONAL') {
    form.payerSharePercentInput = '100';
  }
}

function syncFormFromProps(): void {
  clearErrors();
  confirmingDelete.value = false;

  if (props.item) {
    form.name = props.item.name;
    form.category = props.item.category;
    form.status = props.initialStatusOverride ?? props.item.status;
    form.priceInput = centsToEuroInputString(props.item.priceCents);
    form.purchaseUrl = props.item.purchaseUrl ?? '';
    form.purchasedAtDate = props.item.purchasedAt
      ? isoToDateInput(props.item.purchasedAt)
      : props.initialStatusOverride === 'OWNED'
        ? isoToDateInput(new Date().toISOString())
        : '';
    form.paidByUserId = props.item.paidByUserId ?? '';
    form.shareMode = props.item.shareMode;
    form.payerSharePercentInput = String(props.item.payerSharePercent);
    form.notes = props.item.notes ?? '';
    return;
  }

  form.name = '';
  form.category = 'CAMERA';
  form.status = props.initialStatusOverride ?? 'WISHLIST';
  form.priceInput = '';
  form.purchaseUrl = '';
  form.purchasedAtDate =
    form.status === 'OWNED' ? isoToDateInput(new Date().toISOString()) : '';
  form.paidByUserId = '';
  form.shareMode = 'SPLIT_50_50';
  form.payerSharePercentInput = '50';
  form.notes = '';
}

watch(
  [open, () => props.item, () => props.initialStatusOverride],
  ([isOpen]) => {
    if (isOpen) {
      syncFormFromProps();
    }
  },
  { immediate: true },
);

function applyErrorMap(errors: Record<string, string>): void {
  const validKeys: GearFieldName[] = [
    'name',
    'category',
    'status',
    'priceCents',
    'purchaseUrl',
    'purchasedAt',
    'paidByUserId',
    'shareMode',
    'payerSharePercent',
    'notes',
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

  const priceTrimmed = form.priceInput.trim();
  const parsedCents = priceTrimmed === '' ? 0 : parseEuroInputToCents(priceTrimmed);
  if (parsedCents === null) {
    fieldErrors.priceCents = 'Montant invalide (ex : 1099 ou 1 099,50)';
  }

  let purchasedAtIso: string | null = null;
  if (form.purchasedAtDate.trim()) {
    purchasedAtIso = dateInputToUtcIso(form.purchasedAtDate);
    if (!purchasedAtIso) {
      fieldErrors.purchasedAt = 'Format de date invalide';
    }
  }

  const customPercentTrimmed = String(form.payerSharePercentInput).trim();
  const customPercentValue = parsedCustomPercent.value;
  if (form.shareMode === 'CUSTOM') {
    if (customPercentTrimmed === '') {
      fieldErrors.payerSharePercent = 'Le pourcentage de partage est requis (0 à 100 %)';
    } else if (customPercentValue === null) {
      fieldErrors.payerSharePercent = 'Le pourcentage doit être un entier entre 0 et 100';
    }
  }

  const effectivePercent =
    form.shareMode === 'SPLIT_50_50'
      ? 50
      : form.shareMode === 'PERSONAL'
        ? 100
        : (customPercentValue ?? -1);

  const rawPayload = {
    name: form.name,
    category: form.category,
    status: form.status,
    priceCents: parsedCents ?? -1,
    purchaseUrl: form.purchaseUrl,
    purchasedAt: purchasedAtIso,
    paidByUserId: form.paidByUserId,
    shareMode: form.shareMode,
    payerSharePercent: effectivePercent,
    notes: form.notes,
  };

  if (isEditMode.value && props.item) {
    const parsed = updateGearItemSchema.safeParse(rawPayload);
    if (!parsed.success) {
      applyErrorMap(extractZodFieldErrors(parsed.error));
    }
    if (
      !parsed.success ||
      parsedCents === null ||
      Boolean(fieldErrors.purchasedAt) ||
      Boolean(fieldErrors.payerSharePercent)
    ) {
      return;
    }

    isSaving.value = true;
    try {
      const updated = await updateItem(props.item.id, parsed.data);
      toast.success('Équipement mis à jour.');
      emit('saved', updated);
      open.value = false;
    } catch (error: unknown) {
      handleApiMutationError(error);
    } finally {
      isSaving.value = false;
    }
    return;
  }

  const parsed = createGearItemSchema.safeParse(rawPayload);
  if (!parsed.success) {
    applyErrorMap(extractZodFieldErrors(parsed.error));
  }
  if (
    !parsed.success ||
    parsedCents === null ||
    Boolean(fieldErrors.purchasedAt) ||
    Boolean(fieldErrors.payerSharePercent)
  ) {
    return;
  }

  isSaving.value = true;
  try {
    const created = await createItem(parsed.data);
    toast.success('Équipement ajouté à l’inventaire.');
    emit('saved', created);
    open.value = false;
  } catch (error: unknown) {
    handleApiMutationError(error);
  } finally {
    isSaving.value = false;
  }
}

async function handleConfirmDelete(): Promise<void> {
  if (!props.item || isDeleting.value || isSaving.value) {
    return;
  }

  isDeleting.value = true;
  formError.value = null;
  try {
    await deleteItem(props.item.id);
    toast.success('Équipement supprimé.');
    emit('deleted', props.item.id);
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
    <form id="gear-item-form" class="space-y-4" novalidate @submit.prevent="handleSubmit">
      <div
        v-if="formError"
        role="alert"
        class="flex items-start gap-2.5 p-3.5 rounded-lg border border-error/40 bg-error/10 text-sm text-error"
      >
        <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{{ formError }}</span>
      </div>

      <div class="space-y-1.5">
        <label for="gear-form-name" class="block text-sm font-medium text-text-primary">
          Nom de l’équipement <span class="text-error">*</span>
        </label>
        <input
          id="gear-form-name"
          v-model="form.name"
          type="text"
          maxlength="160"
          placeholder="Ex : Boîtier Sony ZV-E10 II + 18-50mm"
          :disabled="isSaving || isDeleting"
          :aria-invalid="fieldErrors.name ? 'true' : undefined"
          :aria-describedby="fieldErrors.name ? 'gear-form-name-error' : undefined"
          :class="[
            'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
            fieldErrors.name ? 'border-error focus:ring-error' : 'border-border',
          ]"
          @input="clearFieldError('name')"
        />
        <p
          v-if="fieldErrors.name"
          id="gear-form-name-error"
          role="alert"
          class="text-xs text-error"
        >
          {{ fieldErrors.name }}
        </p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="space-y-1.5">
          <label for="gear-form-category" class="block text-sm font-medium text-text-primary">
            Catégorie
          </label>
          <select
            id="gear-form-category"
            v-model="form.category"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.category ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.category ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @change="clearFieldError('category')"
          >
            <option v-for="opt in GEAR_CATEGORY_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
          <p v-if="fieldErrors.category" role="alert" class="text-xs text-error">
            {{ fieldErrors.category }}
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="gear-form-status" class="block text-sm font-medium text-text-primary">
            Statut
          </label>
          <select
            id="gear-form-status"
            v-model="form.status"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.status ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.status ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @change="clearFieldError('status')"
          >
            <option v-for="opt in GEAR_STATUS_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
          <p v-if="fieldErrors.status" role="alert" class="text-xs text-error">
            {{ fieldErrors.status }}
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="gear-form-price" class="block text-sm font-medium text-text-primary">
            Prix (€)
          </label>
          <input
            id="gear-form-price"
            v-model="form.priceInput"
            type="text"
            inputmode="decimal"
            placeholder="Ex : 1099,50"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.priceCents ? 'true' : undefined"
            :aria-describedby="fieldErrors.priceCents ? 'gear-form-price-error' : undefined"
            :class="[
              'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm font-mono-num text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.priceCents ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @input="clearFieldError('priceCents')"
          />
          <p
            v-if="fieldErrors.priceCents"
            id="gear-form-price-error"
            role="alert"
            class="text-xs text-error"
          >
            {{ fieldErrors.priceCents }}
          </p>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="space-y-1.5">
          <label for="gear-form-payer" class="block text-sm font-medium text-text-primary">
            Payé par
          </label>
          <select
            id="gear-form-payer"
            v-model="form.paidByUserId"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.paidByUserId ? 'true' : undefined"
            :class="[
              'w-full min-h-[44px] px-3 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.paidByUserId ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @change="clearFieldError('paidByUserId')"
          >
            <option value="">Non renseigné</option>
            <option v-for="member in users" :key="member.id" :value="member.id">
              {{ member.name }}
            </option>
          </select>
          <p v-if="fieldErrors.paidByUserId" role="alert" class="text-xs text-error">
            {{ fieldErrors.paidByUserId }}
          </p>
        </div>

        <div class="space-y-1.5 min-w-0">
          <label for="gear-form-purchased-at" class="block text-sm font-medium text-text-primary">
            Date d’achat
          </label>
          <input
            id="gear-form-purchased-at"
            v-model="form.purchasedAtDate"
            type="date"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.purchasedAt ? 'true' : undefined"
            :class="[
              'w-full min-w-0 max-w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm font-mono-num text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.purchasedAt ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @input="clearFieldError('purchasedAt')"
          />
          <p v-if="fieldErrors.purchasedAt" role="alert" class="text-xs text-error">
            {{ fieldErrors.purchasedAt }}
          </p>
        </div>
      </div>

      <div class="p-3.5 rounded-xl border border-border bg-surface-elevated/50 space-y-3">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="text-sm font-medium text-text-primary">Mode de partage</span>
          <span class="text-xs font-mono-num text-text-muted">
            Payeur {{ sharePreview.effectivePercent }} % · Co-fondateur
            {{ 100 - sharePreview.effectivePercent }} %
          </span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Mode de partage">
          <button
            v-for="opt in GEAR_SHARE_MODE_OPTIONS"
            :key="opt.value"
            type="button"
            role="radio"
            :aria-checked="form.shareMode === opt.value"
            :disabled="isSaving || isDeleting"
            :class="[
              'min-h-[44px] px-3 py-2 rounded-lg border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              form.shareMode === opt.value
                ? 'border-primary bg-primary/15 text-text-primary'
                : 'border-border bg-surface text-text-muted hover:text-text-primary',
            ]"
            @click="handleShareModeChange(opt.value)"
          >
            <span class="block text-xs font-semibold">{{ opt.label }}</span>
          </button>
        </div>

        <div v-if="form.shareMode === 'CUSTOM'" class="space-y-1.5">
          <label for="gear-form-share-percent" class="block text-xs font-medium text-text-primary">
            Part assumée par le payeur (%)
          </label>
          <input
            id="gear-form-share-percent"
            v-model="form.payerSharePercentInput"
            type="text"
            inputmode="numeric"
            placeholder="Ex : 60"
            :disabled="isSaving || isDeleting"
            :aria-invalid="fieldErrors.payerSharePercent ? 'true' : undefined"
            :aria-describedby="fieldErrors.payerSharePercent ? 'gear-form-share-percent-error' : undefined"
            :class="[
              'w-full sm:w-40 min-h-[44px] px-3 py-2 rounded-lg border bg-surface text-base sm:text-sm font-mono-num text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
              fieldErrors.payerSharePercent ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @input="clearFieldError('payerSharePercent')"
          />
          <p
            v-if="fieldErrors.payerSharePercent"
            id="gear-form-share-percent-error"
            role="alert"
            class="text-xs text-error"
          >
            {{ fieldErrors.payerSharePercent }}
          </p>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-xs font-mono-num">
          <span class="text-text-muted">
            Part payeur :
            <strong class="text-text-primary">{{ formatCentsToEur(sharePreview.payerShareCents) }}</strong>
          </span>
          <span class="text-text-muted">
            Part co-fondateur :
            <strong class="text-text-primary">{{ formatCentsToEur(sharePreview.otherShareCents) }}</strong>
          </span>
        </div>
      </div>

      <div class="space-y-1.5">
        <label for="gear-form-url" class="block text-sm font-medium text-text-primary">
          Lien produit (http/https)
        </label>
        <input
          id="gear-form-url"
          v-model="form.purchaseUrl"
          type="url"
          maxlength="500"
          placeholder="https://www.sony.fr/..."
          :disabled="isSaving || isDeleting"
          :aria-invalid="fieldErrors.purchaseUrl ? 'true' : undefined"
          :class="[
            'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
            fieldErrors.purchaseUrl ? 'border-error focus:ring-error' : 'border-border',
          ]"
          @input="clearFieldError('purchaseUrl')"
        />
        <p v-if="fieldErrors.purchaseUrl" role="alert" class="text-xs text-error">
          {{ fieldErrors.purchaseUrl }}
        </p>
      </div>

      <div class="space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <label for="gear-form-notes" class="block text-sm font-medium text-text-primary">
            Notes
          </label>
          <span class="text-[11px] text-text-muted font-mono-num">{{ form.notes.length }}/2000</span>
        </div>
        <textarea
          id="gear-form-notes"
          v-model="form.notes"
          rows="3"
          maxlength="2000"
          placeholder="Garantie, accessoires inclus, état..."
          :disabled="isSaving || isDeleting"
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

      <div
        v-if="isEditMode && confirmingDelete"
        role="alert"
        class="p-3.5 rounded-xl border border-error/40 bg-error/10 space-y-3"
      >
        <p class="text-sm font-semibold text-error">
          Supprimer définitivement cet équipement ?
        </p>
        <p class="text-xs text-text-muted">
          Les check-lists de tournage liées conserveront leur libellé sans lien cassé.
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
            form="gear-item-form"
            variant="primary"
            size="md"
            class="w-full sm:w-auto"
            :loading="isSaving"
            :disabled="isDeleting"
          >
            {{ isEditMode ? 'Enregistrer' : 'Ajouter' }}
          </AppButton>
        </div>
      </div>
    </template>
  </AppModal>
</template>
