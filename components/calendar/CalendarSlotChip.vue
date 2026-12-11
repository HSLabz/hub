<script setup lang="ts">
import { Check, ExternalLink, Loader2 } from 'lucide-vue-next';
import type { PublicationSlot, PublicationSlotStatus } from '#shared/types/calendar';
import {
  formatLocalTime,
  formatUtcTime,
  getPlatformMeta,
  getSlotStatusMeta,
} from '~/utils/calendar';

interface Props {
  slotItem: PublicationSlot;
  updating?: boolean;
  compact?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  updating: false,
  compact: false,
});

interface Emits {
  (e: 'open', slotItem: PublicationSlot): void;
  (e: 'quick-status', payload: { id: string; status: PublicationSlotStatus }): void;
}

const emit = defineEmits<Emits>();

const { getPlatformColor } = useSocialSettings();

const platformMeta = computed(() => getPlatformMeta(props.slotItem.platform));
const statusMeta = computed(() => getSlotStatusMeta(props.slotItem.status));
const isPublished = computed<boolean>(() => props.slotItem.status === 'PUBLISHED');
</script>

<template>
  <article
    :class="[
      'group min-w-0 w-full overflow-hidden rounded-lg border transition-colors duration-150',
      compact ? 'p-2 space-y-1.5' : 'p-2.5 space-y-2',
      slotItem.status === 'SKIPPED'
        ? 'border-border/60 bg-surface-elevated/40 opacity-75'
        : isPublished
          ? 'border-success/35 bg-surface hover:border-success/60'
          : 'border-border bg-surface hover:border-primary/45',
    ]"
  >
    <div class="flex items-center justify-between gap-1 min-w-0">
      <AppBadge
        :variant="platformMeta.badgeVariant"
        :dot-color="getPlatformColor(platformMeta.group)"
        size="sm"
        dot
      >
        <span class="truncate">{{ compact ? platformMeta.shortLabel : platformMeta.label }}</span>
      </AppBadge>

      <span class="text-[11px] font-mono-num font-medium text-text-muted shrink-0">
        <ClientOnly>
          {{ formatLocalTime(slotItem.scheduledAt) }}
          <template #fallback>{{ formatUtcTime(slotItem.scheduledAt) }}</template>
        </ClientOnly>
      </span>
    </div>

    <button
      type="button"
      class="text-left min-w-0 w-full text-xs font-semibold text-text-primary hover:text-primary transition-colors line-clamp-2 break-words [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
      @click="emit('open', slotItem)"
    >
      {{ slotItem.contentItem.title }}
    </button>

    <div class="flex flex-wrap items-center justify-between gap-1.5 pt-0.5 min-w-0">
      <AppBadge :variant="statusMeta.badgeVariant" size="sm" dot>
        <span class="truncate">{{ statusMeta.label }}</span>
      </AppBadge>

      <div class="flex items-center gap-1 shrink-0">
        <a
          v-if="slotItem.publishedUrl"
          :href="slotItem.publishedUrl"
          target="_blank"
          rel="noopener noreferrer"
          :aria-label="`Ouvrir le lien publié de ${slotItem.contentItem.title}`"
          :class="[
            'inline-flex items-center justify-center rounded-md text-primary hover:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            compact ? 'w-7 h-7' : 'w-10 h-10 sm:w-8 sm:h-8',
          ]"
          @click.stop
        >
          <ExternalLink class="w-3.5 h-3.5" aria-hidden="true" />
        </a>

        <button
          v-if="!isPublished"
          type="button"
          :disabled="updating"
          :aria-label="`Marquer ${slotItem.contentItem.title} comme publié`"
          title="Publier en 1 clic"
          :class="[
            'inline-flex items-center justify-center rounded-md border border-success/35 bg-success/10 text-success hover:bg-[#15803D] hover:text-white disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-success',
            compact ? 'w-7 h-7' : 'w-10 h-10 sm:w-8 sm:h-8',
          ]"
          @click.stop="emit('quick-status', { id: slotItem.id, status: 'PUBLISHED' })"
        >
          <Loader2 v-if="updating" class="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          <Check v-else class="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  </article>
</template>
