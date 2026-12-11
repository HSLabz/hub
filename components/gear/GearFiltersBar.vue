<script setup lang="ts">
import { Loader2, Plus, RotateCcw, Search, X } from 'lucide-vue-next';
import type { UserSummary } from '#shared/types/auth';
import type { GearCategory, GearStatus } from '#shared/types/gear';
import { GEAR_CATEGORY_OPTIONS, GEAR_STATUS_OPTIONS } from '~/utils/gear';

interface Props {
  users: readonly UserSummary[];
  totalCount: number;
  hasActiveFilters: boolean;
  refreshing?: boolean;
}

withDefaults(defineProps<Props>(), {
  refreshing: false,
});

interface Emits {
  (e: 'reset'): void;
  (e: 'create'): void;
}

const emit = defineEmits<Emits>();

const search = defineModel<string>('search', { default: '' });
const status = defineModel<GearStatus | ''>('status', { default: '' });
const category = defineModel<GearCategory | ''>('category', { default: '' });
const paidByUserId = defineModel<string>('paidByUserId', { default: '' });

const searchInputId = 'gear-search-input';
const categorySelectId = 'gear-category-filter';
const payerSelectId = 'gear-payer-filter';
</script>

<template>
  <section
    aria-label="Filtres et actions matériel"
    class="rounded-xl border border-border bg-surface p-3.5 space-y-2.5"
  >
    <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
      <div class="flex items-center gap-3 flex-1 min-w-0">
        <h1 class="font-display text-lg font-bold text-text-primary shrink-0">
          Matos
        </h1>
        <div class="relative flex-1 min-w-0 max-w-sm">
          <label :for="searchInputId" class="sr-only">Rechercher un équipement</label>
          <Search
            class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted"
            aria-hidden="true"
          />
          <input
            :id="searchInputId"
            v-model="search"
            type="search"
            placeholder="Rechercher caméra, micro, trépied..."
            class="w-full min-h-[44px] pl-9 pr-11 py-1.5 rounded-lg border border-border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 transition-colors focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <button
            v-if="search"
            type="button"
            aria-label="Effacer la recherche"
            class="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-10 h-10 rounded-md text-text-muted hover:text-text-primary hover:bg-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            @click="search = ''"
          >
            <X class="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <AppButton variant="primary" size="sm" class="min-h-[40px]" @click="emit('create')">
        <template #icon-left>
          <Plus class="w-4 h-4" aria-hidden="true" />
        </template>
        <span>Ajouter un équipement</span>
      </AppButton>
    </div>

    <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 pt-2.5 border-t border-border/70">
      <div
        class="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-1.5 pb-0.5 sm:pb-0 min-w-0"
        role="group"
        aria-label="Filtrer par statut"
      >
        <button
          type="button"
          :aria-pressed="status === ''"
          :class="[
            'min-h-[40px] px-3 rounded-full text-xs font-medium border shrink-0 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            status === ''
              ? 'bg-primary/15 text-primary border-primary/35'
              : 'bg-surface-elevated text-text-muted border-border hover:text-text-primary',
          ]"
          @click="status = ''"
        >
          Tous
        </button>

        <button
          v-for="opt in GEAR_STATUS_OPTIONS"
          :key="opt.value"
          type="button"
          :aria-pressed="status === opt.value"
          :class="[
            'min-h-[40px] px-3 rounded-full text-xs font-medium border shrink-0 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            status === opt.value
              ? 'bg-primary/15 text-primary border-primary/35'
              : 'bg-surface-elevated text-text-muted border-border hover:text-text-primary',
          ]"
          @click="status = opt.value"
        >
          {{ opt.label }}
        </button>
      </div>

      <div class="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
        <div class="min-w-0">
          <label :for="categorySelectId" class="sr-only">Filtrer par catégorie</label>
          <select
            :id="categorySelectId"
            v-model="category"
            class="w-full sm:w-auto min-h-[42px] px-2.5 py-1.5 rounded-lg border border-border bg-surface-elevated text-base sm:text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">Toutes catégories</option>
            <option v-for="opt in GEAR_CATEGORY_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
        </div>

        <div class="min-w-0">
          <label :for="payerSelectId" class="sr-only">Filtrer par payeur</label>
          <select
            :id="payerSelectId"
            v-model="paidByUserId"
            class="w-full sm:w-auto min-h-[42px] px-2.5 py-1.5 rounded-lg border border-border bg-surface-elevated text-base sm:text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">Tous payeurs</option>
            <option v-for="member in users" :key="member.id" :value="member.id">
              {{ member.name }}
            </option>
            <option value="unassigned">Non renseigné</option>
          </select>
        </div>

        <div class="col-span-2 flex items-center justify-between sm:justify-end gap-2">
          <span class="inline-flex items-center gap-1.5 text-xs text-text-muted font-mono-num">
            <Loader2
              v-if="refreshing"
              class="w-3.5 h-3.5 animate-spin text-primary shrink-0"
              aria-hidden="true"
            />
            <span>{{ totalCount }} {{ totalCount > 1 ? 'items' : 'item' }}</span>
          </span>
          <AppButton
            v-if="hasActiveFilters"
            variant="ghost"
            size="sm"
            @click="emit('reset')"
          >
            <template #icon-left>
              <RotateCcw class="w-3.5 h-3.5" aria-hidden="true" />
            </template>
            <span>Réinitialiser</span>
          </AppButton>
        </div>
      </div>
    </div>
  </section>
</template>
