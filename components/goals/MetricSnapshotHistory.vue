<script setup lang="ts">
import { Loader2, Plus, Trash2 } from 'lucide-vue-next';
import type { MetricPlatform, MetricSnapshot } from '#shared/types/goals';
import { formatLocalShortDateTime, formatUtcShortDateTime } from '~/utils/calendar';
import {
  formatCompactNumber,
  formatIntegerWithSpaces,
  getMetricPlatformMeta,
  METRIC_PLATFORM_OPTIONS,
} from '~/utils/goals';

interface Props {
  snapshots: readonly MetricSnapshot[];
  deletingIds: readonly string[];
  refreshing?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  refreshing: false,
});

const selectedPlatform = defineModel<MetricPlatform | ''>('selectedPlatform', { default: '' });

interface Emits {
  (e: 'delete', id: string): void;
  (e: 'add'): void;
}

const emit = defineEmits<Emits>();

const { isPlatformEnabled, getPlatformColor } = useSocialSettings();

const availablePlatformOptions = computed(() =>
  METRIC_PLATFORM_OPTIONS.filter((opt) => isPlatformEnabled(opt.value)),
);

const confirmingDeleteId = ref<string | null>(null);

function isDeleting(id: string): boolean {
  return props.deletingIds.includes(id);
}

function handleConfirmDelete(id: string): void {
  confirmingDeleteId.value = null;
  emit('delete', id);
}
</script>

<template>
  <AppCard padding="md">
    <template #header>
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 w-full">
        <div class="min-w-0">
          <h2 class="text-base font-semibold text-text-primary">
            Historique des relevés
          </h2>
          <p class="mt-0.5 text-sm text-text-muted">
            Journal chronologique des mesures manuelles saisies par le duo.
          </p>
        </div>

        <AppButton variant="outline" size="sm" class="self-start sm:self-auto shrink-0 min-h-[40px] sm:min-h-[36px]" @click="emit('add')">
          <template #icon-left>
            <Plus class="w-4 h-4" aria-hidden="true" />
          </template>
          <span>+ Relevé</span>
        </AppButton>
      </div>
    </template>

    <div class="space-y-4">
      <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2">
        <div
          class="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-1.5 pb-0.5 sm:pb-0 min-w-0"
          role="group"
          aria-label="Filtrer l’historique par plateforme"
        >
          <button
            type="button"
            :aria-pressed="selectedPlatform === ''"
            :class="[
              'min-h-[40px] sm:min-h-[34px] px-3 rounded-full text-xs font-medium border shrink-0 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              selectedPlatform === ''
                ? 'bg-primary/15 text-primary border-primary/35'
                : 'bg-surface-elevated text-text-muted border-border hover:text-text-primary',
            ]"
            @click="selectedPlatform = ''"
          >
            Toutes
          </button>

          <button
            v-for="opt in availablePlatformOptions"
            :key="opt.value"
            type="button"
            :aria-pressed="selectedPlatform === opt.value"
            :class="[
              'min-h-[40px] sm:min-h-[34px] px-3 rounded-full text-xs font-medium border shrink-0 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              selectedPlatform === opt.value
                ? 'bg-primary/15 text-primary border-primary/35'
                : 'bg-surface-elevated text-text-muted border-border hover:text-text-primary',
            ]"
            @click="selectedPlatform = opt.value"
          >
            {{ opt.label }}
          </button>
        </div>

        <span class="inline-flex items-center gap-1.5 text-xs font-mono-num text-text-muted">
          <Loader2
            v-if="refreshing"
            class="w-3.5 h-3.5 animate-spin text-primary shrink-0"
            aria-hidden="true"
          />
          <span>{{ snapshots.length }} {{ snapshots.length > 1 ? 'relevés' : 'relevé' }}</span>
        </span>
      </div>

      <AppEmptyState
        v-if="snapshots.length === 0"
        title="Aucun relevé pour ce filtre"
        description="Enregistrez un nouveau point de mesure pour suivre l’évolution de vos réseaux."
        action-label="Ajouter un relevé"
        @action="emit('add')"
      />

      <div
        v-else
        :class="['transition-opacity duration-150', refreshing ? 'opacity-65' : '']"
        :aria-busy="refreshing ? 'true' : undefined"
      >
        <!-- Desktop table -->
        <div class="hidden md:block overflow-x-auto rounded-xl border border-border">
          <table class="w-full text-left border-collapse text-sm">
            <thead>
              <tr class="border-b border-border bg-surface-elevated/70 text-xs uppercase tracking-wider text-text-muted">
                <th class="py-3 px-4 font-semibold">Plateforme</th>
                <th class="py-3 px-4 font-semibold">Date</th>
                <th class="py-3 px-4 font-semibold text-right">Abonnés</th>
                <th class="py-3 px-4 font-semibold text-right">Vues / mois</th>
                <th class="py-3 px-4 font-semibold">Notes</th>
                <th class="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border/70">
              <tr
                v-for="snap in snapshots"
                :key="snap.id"
                class="hover:bg-surface-elevated/40 transition-colors"
              >
                <td class="py-3 px-4">
                  <AppBadge
                    :variant="getMetricPlatformMeta(snap.platform).badgeVariant"
                    :dot-color="getPlatformColor(snap.platform)"
                    size="sm"
                    dot
                  >
                    {{ getMetricPlatformMeta(snap.platform).label }}
                  </AppBadge>
                </td>
                <td class="py-3 px-4 font-mono-num text-xs text-text-muted whitespace-nowrap">
                  <ClientOnly>
                    {{ formatLocalShortDateTime(snap.recordedAt) }}
                    <template #fallback>{{ formatUtcShortDateTime(snap.recordedAt) }}</template>
                  </ClientOnly>
                </td>
                <td class="py-3 px-4 font-mono-num font-semibold text-text-primary text-right whitespace-nowrap">
                  {{ formatIntegerWithSpaces(snap.followersCount) }}
                </td>
                <td class="py-3 px-4 font-mono-num text-text-muted text-right whitespace-nowrap">
                  {{ snap.monthlyViews !== null ? formatCompactNumber(snap.monthlyViews) : '—' }}
                </td>
                <td class="py-3 px-4 text-xs text-text-muted max-w-[260px] truncate">
                  {{ snap.notes ?? '—' }}
                </td>
                <td class="py-3 px-4 text-right whitespace-nowrap">
                  <div
                    v-if="confirmingDeleteId === snap.id"
                    class="inline-flex items-center gap-1.5"
                  >
                    <AppButton
                      variant="outline"
                      size="sm"
                      :disabled="isDeleting(snap.id)"
                      @click="confirmingDeleteId = null"
                    >
                      Non
                    </AppButton>
                    <AppButton
                      variant="danger"
                      size="sm"
                      :loading="isDeleting(snap.id)"
                      @click="handleConfirmDelete(snap.id)"
                    >
                      Supprimer
                    </AppButton>
                  </div>
                  <AppButton
                    v-else
                    variant="ghost"
                    size="sm"
                    icon-only
                    class="text-text-muted hover:text-error"
                    :disabled="isDeleting(snap.id)"
                    :aria-label="`Supprimer le relevé ${getMetricPlatformMeta(snap.platform).label}`"
                    @click="confirmingDeleteId = snap.id"
                  >
                    <Trash2 class="w-4 h-4" aria-hidden="true" />
                  </AppButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Mobile stacked cards -->
        <ul class="md:hidden space-y-2.5">
          <li
            v-for="snap in snapshots"
            :key="`mobile-${snap.id}`"
            class="min-w-0 overflow-hidden rounded-xl border border-border bg-surface-elevated/50 p-3.5 space-y-2.5"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <AppBadge
                  :variant="getMetricPlatformMeta(snap.platform).badgeVariant"
                  :dot-color="getPlatformColor(snap.platform)"
                  size="sm"
                  dot
                >
                  {{ getMetricPlatformMeta(snap.platform).shortLabel }}
                </AppBadge>
                <span class="font-mono-num text-xs text-text-muted truncate">
                  <ClientOnly>
                    {{ formatLocalShortDateTime(snap.recordedAt) }}
                    <template #fallback>{{ formatUtcShortDateTime(snap.recordedAt) }}</template>
                  </ClientOnly>
                </span>
              </div>

              <AppButton
                variant="ghost"
                size="sm"
                icon-only
                class="text-text-muted hover:text-error"
                :disabled="isDeleting(snap.id)"
                :aria-label="`Supprimer le relevé ${getMetricPlatformMeta(snap.platform).label}`"
                @click="confirmingDeleteId = confirmingDeleteId === snap.id ? null : snap.id"
              >
                <Trash2 class="w-4 h-4" aria-hidden="true" />
              </AppButton>
            </div>

            <div class="flex items-center justify-between gap-2 text-xs font-mono-num">
              <span class="font-bold text-text-primary">
                {{ formatIntegerWithSpaces(snap.followersCount) }} abonnés
              </span>
              <span class="text-text-muted">
                Vues : {{ snap.monthlyViews !== null ? formatCompactNumber(snap.monthlyViews) : '—' }}
              </span>
            </div>

            <p v-if="snap.notes" class="text-xs text-text-muted break-words [overflow-wrap:anywhere]">
              {{ snap.notes }}
            </p>

            <div
              v-if="confirmingDeleteId === snap.id"
              role="alert"
              class="flex items-center justify-between gap-2 pt-2 border-t border-error/30 text-xs"
            >
              <span class="text-error font-medium">Supprimer ce relevé ?</span>
              <div class="flex items-center gap-2">
                <AppButton
                  variant="outline"
                  size="sm"
                  :disabled="isDeleting(snap.id)"
                  @click="confirmingDeleteId = null"
                >
                  Non
                </AppButton>
                <AppButton
                  variant="danger"
                  size="sm"
                  :loading="isDeleting(snap.id)"
                  @click="handleConfirmDelete(snap.id)"
                >
                  Supprimer
                </AppButton>
              </div>
            </div>
          </li>
        </ul>
      </div>
    </div>
  </AppCard>
</template>
