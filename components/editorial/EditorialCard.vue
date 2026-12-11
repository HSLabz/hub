<script setup lang="ts">
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  ExternalLink,
  GripVertical,
  Loader2,
} from 'lucide-vue-next';
import type { ContentItem, ContentStatus } from '#shared/types/editorial';
import {
  getAdjacentContentStatuses,
  getContentFormatMeta,
  getContentPillarMeta,
  getContentPriorityMeta,
  getContentStatusMeta,
} from '~/utils/editorial';
import { getMetricPlatformMeta } from '~/utils/goals';

interface Props {
  item: ContentItem;
  moving?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  moving: false,
});

interface Emits {
  (e: 'open', item: ContentItem): void;
  (e: 'move-status', payload: { id: string; status: ContentStatus }): void;
  (e: 'dragstart-item', item: ContentItem): void;
  (e: 'dragend-item'): void;
}

const emit = defineEmits<Emits>();

const { getPlatformColor } = useSocialSettings();

const pillarMeta = computed(() => getContentPillarMeta(props.item.pillar));
const formatMeta = computed(() => getContentFormatMeta(props.item.format));
const priorityMeta = computed(() => getContentPriorityMeta(props.item.priority));
const adjacent = computed(() => getAdjacentContentStatuses(props.item.status));

const prevMeta = computed(() =>
  adjacent.value.prev ? getContentStatusMeta(adjacent.value.prev) : null,
);
const nextMeta = computed(() =>
  adjacent.value.next ? getContentStatusMeta(adjacent.value.next) : null,
);

function handleDragStart(event: DragEvent): void {
  if (props.moving) {
    event.preventDefault();
    return;
  }
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', props.item.id);
  }
  emit('dragstart-item', props.item);
}

function handleDragEnd(): void {
  emit('dragend-item');
}

function moveToAdjacent(targetStatus: ContentStatus | null): void {
  if (!targetStatus || props.moving) {
    return;
  }
  emit('move-status', { id: props.item.id, status: targetStatus });
}
</script>

<template>
  <article
    :draggable="!moving"
    :class="[
      'group min-w-0 overflow-hidden rounded-lg border border-border bg-surface p-2.5 space-y-1.5 transition-colors duration-150',
      moving ? 'opacity-65 pointer-events-none' : 'hover:border-primary/45 md:cursor-grab md:active:cursor-grabbing',
    ]"
    @dragstart="handleDragStart"
    @dragend="handleDragEnd"
  >
    <div class="flex items-center justify-between gap-1.5 min-w-0">
      <div class="flex items-center gap-1 min-w-0 flex-wrap">
        <AppBadge :variant="pillarMeta.badgeVariant" size="sm">
          <span class="truncate">{{ pillarMeta.label }}</span>
        </AppBadge>
        <span class="text-[10px] font-mono-num text-text-muted">
          {{ formatMeta.shortLabel }}
        </span>
        <AppBadge
          v-if="item.priority === 'HIGH'"
          :variant="priorityMeta.badgeVariant"
          size="sm"
        >
          <span class="truncate">{{ priorityMeta.label }}</span>
        </AppBadge>
        <AppBadge
          v-for="platform in item.targetPlatforms"
          :key="platform"
          :variant="getMetricPlatformMeta(platform).badgeVariant"
          :dot-color="getPlatformColor(platform)"
          size="sm"
          dot
        >
          <span class="truncate">{{ getMetricPlatformMeta(platform).shortLabel }}</span>
        </AppBadge>
      </div>

      <span class="text-text-muted/60 shrink-0" aria-hidden="true">
        <Loader2 v-if="moving" class="w-3.5 h-3.5 animate-spin text-primary" />
        <GripVertical v-else class="hidden md:inline-flex w-3.5 h-3.5 group-hover:text-text-muted" />
      </span>
    </div>

    <button
      type="button"
      class="text-left min-w-0 w-full font-display text-xs sm:text-[13px] font-semibold leading-snug text-text-primary hover:text-primary transition-colors line-clamp-2 break-words [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
      @click="emit('open', item)"
    >
      {{ item.title }}
    </button>

    <div class="pt-1 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-text-muted min-w-0">
      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <span
          class="inline-flex items-center gap-0.5 font-mono-num shrink-0"
          :title="`${item.slotsCount} créneau(x) planifié(s)`"
        >
          <Calendar class="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{{ item.slotsCount }}</span>
        </span>
        <span
          class="inline-flex items-center gap-0.5 font-mono-num shrink-0"
          :title="`${item.shotsCount} plan(s) de tournage`"
        >
          <Clapperboard class="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{{ item.shotsCount }}</span>
        </span>
        <a
          v-if="item.rushLink"
          :href="item.rushLink"
          target="_blank"
          rel="noopener noreferrer"
          :aria-label="`Ouvrir le lien rushs externe de ${item.title}`"
          title="Ouvrir les rushs"
          class="inline-flex items-center justify-center text-primary hover:text-primary-hover shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          @click.stop
        >
          <ExternalLink class="w-3 h-3" aria-hidden="true" />
        </a>
        <div
          v-if="item.assignee"
          class="inline-flex items-center gap-1 min-w-0"
          :title="`Assigné à ${item.assignee.name}`"
        >
          <span
            class="w-2 h-2 rounded-full shrink-0"
            :style="{ backgroundColor: item.assignee.avatarColor }"
            aria-hidden="true"
          />
          <span class="text-[11px] font-medium text-text-primary truncate max-w-[56px]">
            {{ item.assignee.name }}
          </span>
        </div>
      </div>

      <div class="flex items-center gap-1 shrink-0">
        <button
          type="button"
          :disabled="!prevMeta || moving"
          :aria-label="
            prevMeta
              ? `Déplacer ${item.title} vers ${prevMeta.label}`
              : 'Déjà à la première étape'
          "
          class="inline-flex items-center justify-center w-10 h-10 md:w-7 md:h-7 rounded border border-border bg-surface-elevated text-text-muted hover:text-text-primary hover:border-primary/50 disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          @click="moveToAdjacent(adjacent.prev)"
        >
          <ChevronLeft class="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          :disabled="!nextMeta || moving"
          :aria-label="
            nextMeta
              ? `Déplacer ${item.title} vers ${nextMeta.label}`
              : 'Déjà à la dernière étape'
          "
          class="inline-flex items-center justify-center w-10 h-10 md:w-7 md:h-7 rounded border border-border bg-surface-elevated text-text-muted hover:text-text-primary hover:border-primary/50 disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          @click="moveToAdjacent(adjacent.next)"
        >
          <ChevronRight class="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  </article>
</template>
