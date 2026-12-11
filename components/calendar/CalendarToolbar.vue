<script setup lang="ts">
import { CalendarDays, ChevronLeft, ChevronRight, Plus, RotateCcw } from 'lucide-vue-next';
import type { PlatformGroup, PublicationSlotStatus } from '#shared/types/calendar';
import {
  PLATFORM_GROUP_OPTIONS,
  PUBLICATION_SLOT_STATUS_OPTIONS,
} from '~/utils/calendar';

interface Props {
  periodLabel: string;
  totalCount: number;
  hasActiveFilters: boolean;
}

defineProps<Props>();

interface Emits {
  (e: 'prev'): void;
  (e: 'today'): void;
  (e: 'next'): void;
  (e: 'create'): void;
  (e: 'reset-filters'): void;
}

const emit = defineEmits<Emits>();

const viewMode = defineModel<'week' | 'month'>('viewMode', { default: 'week' });
const platformGroup = defineModel<PlatformGroup | ''>('platformGroup', { default: '' });
const status = defineModel<PublicationSlotStatus | ''>('status', { default: '' });

const statusSelectId = 'calendar-status-filter';

const { isPlatformEnabled, getPlatformColor } = useSocialSettings();

const availableGroupOptions = computed(() =>
  PLATFORM_GROUP_OPTIONS.filter((group) => isPlatformEnabled(group.value)),
);
</script>

<template>
  <section
    aria-label="Navigation et filtres du planning éditorial"
    class="rounded-xl border border-border bg-surface p-3.5 space-y-2.5 min-w-0 overflow-hidden"
  >
    <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
      <div class="flex flex-wrap items-center gap-2.5 min-w-0">
        <div class="inline-flex items-center rounded-lg border border-border bg-surface-elevated p-0.5 shrink-0">
          <button
            type="button"
            aria-label="Période précédente"
            class="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-md text-text-muted hover:text-text-primary hover:bg-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            @click="emit('prev')"
          >
            <ChevronLeft class="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            class="min-h-[40px] sm:min-h-[36px] px-3 rounded-md text-xs font-medium text-text-primary hover:bg-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            @click="emit('today')"
          >
            Aujourd'hui
          </button>

          <button
            type="button"
            aria-label="Période suivante"
            class="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-md text-text-muted hover:text-text-primary hover:bg-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            @click="emit('next')"
          >
            <ChevronRight class="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div class="flex items-center gap-2 min-w-0">
          <CalendarDays class="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          <h1 class="font-display text-base sm:text-lg font-bold text-text-primary truncate">
            {{ periodLabel }}
          </h1>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between sm:justify-start gap-2">
        <div
          role="group"
          aria-label="Vue calendrier"
          class="inline-flex items-center p-0.5 rounded-lg border border-border bg-surface-elevated"
        >
          <button
            type="button"
            :aria-pressed="viewMode === 'week'"
            :class="[
              'min-h-[38px] sm:min-h-[34px] px-3 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              viewMode === 'week'
                ? 'bg-primary text-white'
                : 'text-text-muted hover:text-text-primary',
            ]"
            @click="viewMode = 'week'"
          >
            Semaine
          </button>
          <button
            type="button"
            :aria-pressed="viewMode === 'month'"
            :class="[
              'min-h-[38px] sm:min-h-[34px] px-3 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              viewMode === 'month'
                ? 'bg-primary text-white'
                : 'text-text-muted hover:text-text-primary',
            ]"
            @click="viewMode = 'month'"
          >
            Mois
          </button>
        </div>

        <AppButton
          variant="primary"
          size="sm"
          class="min-h-[40px]"
          aria-label="Planifier un créneau"
          @click="emit('create')"
        >
          <template #icon-left>
            <Plus class="w-4 h-4" aria-hidden="true" />
          </template>
          <span>Planifier</span>
        </AppButton>
      </div>
    </div>

    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-2.5 border-t border-border/70 min-w-0">
      <div
        class="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-1.5 min-w-0"
        role="group"
        aria-label="Filtrer par réseau"
      >
        <button
          type="button"
          :aria-pressed="platformGroup === ''"
          :class="[
            'shrink-0 min-h-[36px] sm:min-h-[32px] px-3 rounded-full text-xs font-medium border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            platformGroup === ''
              ? 'bg-primary/15 text-primary border-primary/35'
              : 'bg-surface-elevated text-text-muted border-border hover:text-text-primary',
          ]"
          @click="platformGroup = ''"
        >
          Toutes
        </button>

        <button
          v-for="group in availableGroupOptions"
          :key="group.value"
          type="button"
          :aria-pressed="platformGroup === group.value"
          :class="[
            'shrink-0 inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[32px] px-3 rounded-full text-xs font-medium border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            platformGroup === group.value
              ? 'bg-primary/15 text-primary border-primary/35'
              : 'bg-surface-elevated text-text-muted border-border hover:text-text-primary',
          ]"
          @click="platformGroup = group.value"
        >
          <span
            class="w-2 h-2 rounded-full shrink-0"
            :style="{ backgroundColor: getPlatformColor(group.value) }"
            aria-hidden="true"
          />
          <span>{{ group.label }}</span>
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-2.5 min-w-0">
        <label :for="statusSelectId" class="sr-only">Filtrer par statut</label>
        <select
          :id="statusSelectId"
          v-model="status"
          class="min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-lg border border-border bg-surface-elevated text-base sm:text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="">Tous les statuts</option>
          <option
            v-for="opt in PUBLICATION_SLOT_STATUS_OPTIONS"
            :key="opt.value"
            :value="opt.value"
          >
            {{ opt.label }}
          </option>
        </select>

        <span class="text-xs text-text-muted font-mono-num">
          {{ totalCount }} {{ totalCount > 1 ? 'créneaux' : 'créneau' }}
        </span>

        <AppButton
          v-if="hasActiveFilters"
          variant="ghost"
          size="sm"
          @click="emit('reset-filters')"
        >
          <template #icon-left>
            <RotateCcw class="w-3.5 h-3.5" aria-hidden="true" />
          </template>
          <span>Réinitialiser</span>
        </AppButton>
      </div>
    </div>
  </section>
</template>
