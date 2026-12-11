<script setup lang="ts">
import { Columns3, List, Plus, RotateCcw, Search, X } from 'lucide-vue-next';
import type { UserSummary } from '#shared/types/auth';
import type { ContentFormat, ContentPillar, ContentStatus } from '#shared/types/editorial';
import {
  CONTENT_FORMAT_OPTIONS,
  CONTENT_PILLAR_OPTIONS,
  CONTENT_STATUS_OPTIONS,
} from '~/utils/editorial';

interface Props {
  users: readonly UserSummary[];
  totalCount: number;
  hasActiveFilters: boolean;
}

defineProps<Props>();

interface Emits {
  (e: 'reset'): void;
  (e: 'create'): void;
}

const emit = defineEmits<Emits>();

const search = defineModel<string>('search', { default: '' });
const pillar = defineModel<ContentPillar | ''>('pillar', { default: '' });
const format = defineModel<ContentFormat | ''>('format', { default: '' });
const assigneeId = defineModel<string>('assigneeId', { default: '' });
const status = defineModel<ContentStatus | ''>('status', { default: '' });
const viewMode = defineModel<'kanban' | 'list'>('viewMode', { default: 'kanban' });

const searchInputId = 'editorial-search-input';
const pillarSelectId = 'editorial-pillar-filter';
const formatSelectId = 'editorial-format-filter';
const assigneeSelectId = 'editorial-assignee-filter';
const statusSelectId = 'editorial-status-filter';
</script>

<template>
  <section
    aria-label="Filtres et actions du pipeline vidéos"
    class="rounded-xl border border-border bg-surface p-3.5 space-y-3 min-w-0 overflow-hidden"
  >
    <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
      <div class="flex items-center gap-3 flex-1 min-w-0">
        <h1 class="font-display text-lg font-bold text-text-primary shrink-0">
          Vidéos
        </h1>
        <div class="relative flex-1 min-w-0 max-w-sm">
          <label :for="searchInputId" class="sr-only">Rechercher une vidéo</label>
          <Search
            class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted"
            aria-hidden="true"
          />
          <input
            :id="searchInputId"
            v-model="search"
            type="search"
            placeholder="Rechercher titre, hook..."
            class="w-full min-h-[42px] pl-9 pr-11 py-1.5 rounded-lg border border-border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 transition-colors focus:outline-none focus:ring-2 focus:ring-primary"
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

      <div class="flex flex-wrap items-center justify-between sm:justify-start gap-2">
        <div
          role="group"
          aria-label="Mode d'affichage"
          class="inline-flex items-center p-0.5 rounded-lg border border-border bg-surface-elevated"
        >
          <button
            type="button"
            :aria-pressed="viewMode === 'kanban'"
            :class="[
              'inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-2.5 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              viewMode === 'kanban'
                ? 'bg-primary text-white'
                : 'text-text-muted hover:text-text-primary',
            ]"
            @click="viewMode = 'kanban'"
          >
            <Columns3 class="w-3.5 h-3.5" aria-hidden="true" />
            <span>Kanban</span>
          </button>
          <button
            type="button"
            :aria-pressed="viewMode === 'list'"
            :class="[
              'inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-2.5 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              viewMode === 'list'
                ? 'bg-primary text-white'
                : 'text-text-muted hover:text-text-primary',
            ]"
            @click="viewMode = 'list'"
          >
            <List class="w-3.5 h-3.5" aria-hidden="true" />
            <span>Liste</span>
          </button>
        </div>

        <AppButton variant="primary" size="sm" class="min-h-[40px]" @click="emit('create')">
          <template #icon-left>
            <Plus class="w-4 h-4" aria-hidden="true" />
          </template>
          <span>Nouvelle vidéo</span>
        </AppButton>
      </div>
    </div>

    <div class="grid grid-cols-2 sm:flex sm:flex-wrap lg:grid lg:grid-cols-5 gap-2 items-center pt-2.5 border-t border-border/70">
      <div class="min-w-0 sm:flex-1 sm:min-w-[140px]">
        <label :for="pillarSelectId" class="sr-only">Filtrer par pilier</label>
        <select
          :id="pillarSelectId"
          v-model="pillar"
          class="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border border-border bg-surface-elevated text-base sm:text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="">Tous les piliers</option>
          <option v-for="opt in CONTENT_PILLAR_OPTIONS" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>
      </div>

      <div class="min-w-0 sm:flex-1 sm:min-w-[140px]">
        <label :for="formatSelectId" class="sr-only">Filtrer par format</label>
        <select
          :id="formatSelectId"
          v-model="format"
          class="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border border-border bg-surface-elevated text-base sm:text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="">Tous les formats</option>
          <option v-for="opt in CONTENT_FORMAT_OPTIONS" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>
      </div>

      <div class="min-w-0 sm:flex-1 sm:min-w-[140px]">
        <label :for="assigneeSelectId" class="sr-only">Filtrer par assignation</label>
        <select
          :id="assigneeSelectId"
          v-model="assigneeId"
          class="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border border-border bg-surface-elevated text-base sm:text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="">Tout le duo</option>
          <option v-for="member in users" :key="member.id" :value="member.id">
            {{ member.name }}
          </option>
          <option value="unassigned">Non assigné</option>
        </select>
      </div>

      <div class="min-w-0 sm:flex-1 sm:min-w-[140px]">
        <label :for="statusSelectId" class="sr-only">Filtrer par statut</label>
        <select
          :id="statusSelectId"
          v-model="status"
          class="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg border border-border bg-surface-elevated text-base sm:text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="">Tous les statuts</option>
          <option v-for="opt in CONTENT_STATUS_OPTIONS" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>
      </div>

      <div class="col-span-2 sm:w-auto lg:col-span-1 flex items-center justify-between lg:justify-end gap-2 min-h-[42px]">
        <span class="text-xs text-text-muted font-mono-num">
          {{ totalCount }} {{ totalCount > 1 ? 'vidéos' : 'vidéo' }}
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
  </section>
</template>
