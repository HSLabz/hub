<script setup lang="ts">
import { AlertCircle, Backpack, Check, CheckSquare, Plus, Square, Trash2 } from 'lucide-vue-next';
import type { GearItem } from '#shared/types/gear';
import {
  createShootGearCheckSchema,
  type CreateShootGearCheckInput,
  type GearCheckCounts,
  type ShootGearCheck,
} from '#shared/types/rushes';
import { extractZodFieldErrors } from '~/utils/editorial';
import { getGearCategoryMeta } from '~/utils/gear';
import { computePercentage } from '~/utils/rushes';

interface Props {
  gearChecks: readonly ShootGearCheck[];
  gearCheckCounts: GearCheckCounts;
  busyCheckIds: readonly string[];
  ownedGearItems?: readonly GearItem[];
  importingGear?: boolean;
  creatingCheck?: boolean;
  createFieldErrors?: Record<string, string>;
  createFormError?: string | null;
  resetTrigger?: number;
}

const props = withDefaults(defineProps<Props>(), {
  ownedGearItems: () => [],
  importingGear: false,
  creatingCheck: false,
  createFieldErrors: () => ({}),
  createFormError: null,
  resetTrigger: 0,
});

interface Emits {
  (e: 'create-check', input: CreateShootGearCheckInput): void;
  (e: 'import-gear', gearItem: GearItem): void;
  (e: 'toggle-check', payload: { checkId: string; isChecked: boolean }): void;
  (e: 'delete-check', checkId: string): void;
}

const emit = defineEmits<Emits>();

const newLabel = ref<string>('');
const localLabelError = ref<string | undefined>(undefined);
const confirmingDeleteId = ref<string | null>(null);

const readinessPercent = computed<number>(() =>
  computePercentage(props.gearCheckCounts.checked, props.gearCheckCounts.total),
);

const mergedLabelError = computed<string | undefined>(
  () => localLabelError.value ?? props.createFieldErrors.label,
);

const linkedGearIds = computed<Set<string>>(() => {
  const ids = new Set<string>();
  for (const check of props.gearChecks) {
    if (check.gearItemId) {
      ids.add(check.gearItemId);
    }
  }
  return ids;
});

function isGearAlreadyImported(gearId: string): boolean {
  return linkedGearIds.value.has(gearId);
}

function resetQuickAddForm(): void {
  newLabel.value = '';
  localLabelError.value = undefined;
}

watch(
  () => props.resetTrigger,
  (val, oldVal) => {
    if (val !== oldVal) {
      resetQuickAddForm();
    }
  },
);

function handleCreateSubmit(): void {
  if (props.creatingCheck) {
    return;
  }

  localLabelError.value = undefined;
  const parsed = createShootGearCheckSchema.safeParse({
    label: newLabel.value,
    isChecked: false,
  });

  if (!parsed.success) {
    localLabelError.value = extractZodFieldErrors(parsed.error).label;
    return;
  }

  emit('create-check', parsed.data);
}

function isBusy(checkId: string): boolean {
  return props.busyCheckIds.includes(checkId);
}
</script>

<template>
  <AppCard padding="md" class="space-y-4">
    <template #header>
      <div class="space-y-2 w-full">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-2">
            <Backpack class="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <h2 class="font-display text-base sm:text-lg font-bold text-text-primary">
              Check-list Matériel
            </h2>
          </div>

          <span class="font-mono-num text-sm font-bold text-text-primary">
            {{ gearCheckCounts.checked }} / {{ gearCheckCounts.total }} prêts
          </span>
        </div>

        <div class="h-2 rounded-full bg-surface-elevated overflow-hidden">
          <div
            :class="[
              'h-full rounded-full transition-all duration-300',
              readinessPercent === 100 ? 'bg-success' : 'bg-primary',
            ]"
            :style="{ width: `${readinessPercent}%` }"
          />
        </div>
      </div>
    </template>

    <div class="space-y-4">
      <div
        v-if="ownedGearItems.length > 0"
        class="p-3 rounded-xl border border-border bg-surface-elevated/50 space-y-2.5"
      >
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <p class="text-xs font-semibold uppercase tracking-wider text-text-muted">
            Importer depuis notre matériel
          </p>
          <NuxtLink
            to="/gear"
            class="text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          >
            Inventaire
          </NuxtLink>
        </div>

        <div class="flex flex-wrap gap-2">
          <button
            v-for="gear in ownedGearItems"
            :key="gear.id"
            type="button"
            :disabled="importingGear || isGearAlreadyImported(gear.id)"
            :aria-label="
              isGearAlreadyImported(gear.id)
                ? `${gear.name} déjà dans la check-list`
                : `Importer ${gear.name} dans la check-list`
            "
            :class="[
              'inline-flex items-center gap-1.5 max-w-full min-w-0 min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              isGearAlreadyImported(gear.id)
                ? 'border-success/35 bg-success/10 text-success cursor-default'
                : 'border-border bg-surface text-text-primary hover:border-primary/50 hover:text-primary disabled:opacity-50',
            ]"
            @click="emit('import-gear', gear)"
          >
            <Check
              v-if="isGearAlreadyImported(gear.id)"
              class="w-3.5 h-3.5 shrink-0"
              aria-hidden="true"
            />
            <Plus v-else class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate max-w-[200px]">{{ gear.name }}</span>
            <span class="text-[10px] text-text-muted shrink-0">
              ({{ getGearCategoryMeta(gear.category).label.split(' ')[0] }})
            </span>
          </button>
        </div>
      </div>

      <form class="space-y-2" novalidate @submit.prevent="handleCreateSubmit">
        <div
          v-if="createFormError"
          role="alert"
          class="flex items-start gap-2 p-2.5 rounded-lg border border-error/40 bg-error/10 text-xs text-error"
        >
          <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{{ createFormError }}</span>
        </div>

        <label for="new-gear-check-label" class="sr-only">
          Ajouter un équipement à la check-list
        </label>
        <div class="flex items-stretch gap-2">
          <input
            id="new-gear-check-label"
            v-model="newLabel"
            type="text"
            maxlength="120"
            placeholder="Ex: Batteries x3 chargées"
            :disabled="creatingCheck"
            :aria-invalid="mergedLabelError ? 'true' : undefined"
            :class="[
              'flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary',
              mergedLabelError ? 'border-error focus:ring-error' : 'border-border',
            ]"
            @input="localLabelError = undefined"
          />
          <AppButton
            type="submit"
            variant="secondary"
            size="md"
            class="px-3 shrink-0"
            :loading="creatingCheck"
          >
            <template #icon-left>
              <Plus class="w-4 h-4" aria-hidden="true" />
            </template>
            <span>Ajouter</span>
          </AppButton>
        </div>
        <p v-if="mergedLabelError" role="alert" class="text-xs text-error">
          {{ mergedLabelError }}
        </p>
      </form>

      <AppEmptyState
        v-if="gearChecks.length === 0"
        title="Check-list matériel vide"
        description="Ajoutez boîtier, micros, trépied, batteries ou cartes SD à vérifier avant de partir."
      />

      <ul v-else class="space-y-2">
        <li
          v-for="check in gearChecks"
          :key="check.id"
          class="space-y-1.5"
        >
          <div
            :class="[
              'flex items-center gap-2 rounded-xl border transition-colors',
              check.isChecked
                ? 'border-success/35 bg-success/10'
                : 'border-border bg-surface-elevated/60 hover:border-primary/45',
              isBusy(check.id) ? 'opacity-65' : '',
            ]"
          >
            <button
              type="button"
              role="checkbox"
              :aria-checked="check.isChecked"
              :disabled="isBusy(check.id)"
              class="flex-1 min-w-0 flex items-center gap-3 min-h-[48px] px-3.5 py-2.5 text-left rounded-l-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              @click="emit('toggle-check', { checkId: check.id, isChecked: !check.isChecked })"
            >
              <CheckSquare
                v-if="check.isChecked"
                class="w-5 h-5 text-success shrink-0"
                aria-hidden="true"
              />
              <Square
                v-else
                class="w-5 h-5 text-text-muted shrink-0"
                aria-hidden="true"
              />
              <span
                :class="[
                  'text-sm font-medium min-w-0 flex-1 break-words',
                  check.isChecked ? 'line-through text-text-muted' : 'text-text-primary',
                ]"
              >
                {{ check.label }}
              </span>
              <AppBadge
                v-if="check.gearItemId"
                variant="default"
                size="sm"
                class="shrink-0"
              >
                Inventaire
              </AppBadge>
            </button>

            <button
              type="button"
              :disabled="isBusy(check.id)"
              :aria-label="`Retirer ${check.label} de la check-list`"
              class="inline-flex items-center justify-center w-11 h-11 mr-1 rounded-lg text-text-muted hover:text-error hover:bg-error/10 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
              @click="
                confirmingDeleteId = confirmingDeleteId === check.id ? null : check.id
              "
            >
              <Trash2 class="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div
            v-if="confirmingDeleteId === check.id"
            role="alert"
            class="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-error/40 bg-error/10 text-xs"
          >
            <span class="text-error font-medium">Retirer cet équipement ?</span>
            <div class="flex items-center gap-2 shrink-0">
              <AppButton variant="outline" size="sm" @click="confirmingDeleteId = null">
                Non
              </AppButton>
              <AppButton
                variant="danger"
                size="sm"
                :loading="isBusy(check.id)"
                @click="emit('delete-check', check.id)"
              >
                Retirer
              </AppButton>
            </div>
          </div>
        </li>
      </ul>
    </div>
  </AppCard>
</template>
