<script setup lang="ts">
import { ArrowRight, CalendarClock, CloudSun, MapPin, Pencil } from 'lucide-vue-next';
import type { ShootSession } from '#shared/types/rushes';
import { formatLocalShortDateTime, formatUtcShortDateTime } from '~/utils/calendar';
import { computePercentage, getShootSessionStatusMeta } from '~/utils/rushes';

interface Props {
  session: ShootSession;
}

const props = defineProps<Props>();

interface Emits {
  (e: 'edit', session: ShootSession): void;
}

const emit = defineEmits<Emits>();

const statusMeta = computed(() => getShootSessionStatusMeta(props.session.status));
const shotsPercent = computed<number>(() =>
  computePercentage(props.session.shotCounts.shot, props.session.shotCounts.total),
);
const gearPercent = computed<number>(() =>
  computePercentage(props.session.gearCheckCounts.checked, props.session.gearCheckCounts.total),
);
</script>

<template>
  <AppCard interactive padding="md" class="flex flex-col justify-between h-full">
    <div class="space-y-4">
      <div class="flex items-start justify-between gap-3">
        <div class="space-y-1.5 min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <AppBadge :variant="statusMeta.badgeVariant" size="sm" dot>
              {{ statusMeta.label }}
            </AppBadge>
            <span class="inline-flex items-center gap-1.5 text-xs font-mono-num text-text-muted">
              <CalendarClock class="w-3.5 h-3.5" aria-hidden="true" />
              <ClientOnly>
                {{ formatLocalShortDateTime(session.scheduledAt) }}
                <template #fallback>{{ formatUtcShortDateTime(session.scheduledAt) }}</template>
              </ClientOnly>
            </span>
          </div>

          <h3 class="font-display text-base sm:text-lg font-bold text-text-primary leading-snug min-w-0 break-words [overflow-wrap:anywhere]">
            <NuxtLink
              :to="`/rushes/${session.id}`"
              class="hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
            >
              {{ session.title }}
            </NuxtLink>
          </h3>
        </div>

        <AppButton
          variant="ghost"
          size="sm"
          icon-only
          :aria-label="`Modifier la séance ${session.title}`"
          @click="emit('edit', session)"
        >
          <Pencil class="w-4 h-4" aria-hidden="true" />
        </AppButton>
      </div>

      <div v-if="session.location || session.weatherNotes" class="space-y-1 text-xs text-text-muted">
        <p v-if="session.location" class="flex items-center gap-1.5 truncate">
          <MapPin class="w-3.5 h-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span class="truncate">{{ session.location }}</span>
        </p>
        <p v-if="session.weatherNotes" class="flex items-center gap-1.5 truncate">
          <CloudSun class="w-3.5 h-3.5 shrink-0 text-text-muted" aria-hidden="true" />
          <span class="truncate">{{ session.weatherNotes }}</span>
        </p>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <div class="p-2.5 rounded-lg bg-surface-elevated border border-border space-y-1.5">
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="font-medium text-text-muted">Plans</span>
            <span class="font-mono-num font-bold text-text-primary">
              {{ session.shotCounts.shot }}/{{ session.shotCounts.total }}
            </span>
          </div>
          <div class="h-1.5 rounded-full bg-surface overflow-hidden">
            <div
              class="h-full rounded-full bg-success transition-all duration-300"
              :style="{ width: `${shotsPercent}%` }"
            />
          </div>
        </div>

        <div class="p-2.5 rounded-lg bg-surface-elevated border border-border space-y-1.5">
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="font-medium text-text-muted">Matos</span>
            <span class="font-mono-num font-bold text-text-primary">
              {{ session.gearCheckCounts.checked }}/{{ session.gearCheckCounts.total }}
            </span>
          </div>
          <div class="h-1.5 rounded-full bg-surface overflow-hidden">
            <div
              class="h-full rounded-full bg-primary transition-all duration-300"
              :style="{ width: `${gearPercent}%` }"
            />
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex items-center justify-between gap-3">
        <AppButton
          variant="primary"
          size="md"
          block
          :to="`/rushes/${session.id}`"
        >
          <span>Ouvrir Mode Terrain</span>
          <template #icon-right>
            <ArrowRight class="w-4 h-4" aria-hidden="true" />
          </template>
        </AppButton>
      </div>
    </template>
  </AppCard>
</template>
