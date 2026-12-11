<script setup lang="ts">
import { Plus } from 'lucide-vue-next';
import type { ContentItem, ContentStatus } from '#shared/types/editorial';
import { CONTENT_STATUS_OPTIONS, groupContentItemsByStatus } from '~/utils/editorial';

interface Props {
  items: readonly ContentItem[];
  movingIds: readonly string[];
}

const props = defineProps<Props>();

interface Emits {
  (e: 'open', item: ContentItem): void;
  (e: 'move-status', payload: { id: string; status: ContentStatus }): void;
  (e: 'create-in-status', status: ContentStatus): void;
}

const emit = defineEmits<Emits>();

const draggingItemId = ref<string | null>(null);
const dragOverStatus = ref<ContentStatus | null>(null);

const groupedItems = computed(() => groupContentItemsByStatus(props.items));

function pickFirstNonEmptyStatus(
  itemsByStatus: Record<ContentStatus, ContentItem[]>,
): ContentStatus {
  const firstWithItems = CONTENT_STATUS_OPTIONS.find((col) => itemsByStatus[col.value].length > 0);
  if (firstWithItems) {
    return firstWithItems.value;
  }
  return 'IDEA';
}

const activeMobileStatus = ref<ContentStatus>(pickFirstNonEmptyStatus(groupedItems.value));
const userSelectedEmptyTab = ref<boolean>(false);

function selectMobileStatus(status: ContentStatus): void {
  activeMobileStatus.value = status;
  userSelectedEmptyTab.value = groupedItems.value[status].length === 0;
}

watch(
  groupedItems,
  (nextGrouped) => {
    if (nextGrouped[activeMobileStatus.value].length > 0) {
      userSelectedEmptyTab.value = false;
      return;
    }
    if (!userSelectedEmptyTab.value) {
      activeMobileStatus.value = pickFirstNonEmptyStatus(nextGrouped);
    }
  },
);

function isMoving(id: string): boolean {
  return props.movingIds.includes(id);
}

function handleDragStartItem(item: ContentItem): void {
  draggingItemId.value = item.id;
}

function handleDragEndItem(): void {
  draggingItemId.value = null;
  dragOverStatus.value = null;
}

function handleDragOver(status: ContentStatus): void {
  dragOverStatus.value = status;
}

function handleDragLeave(status: ContentStatus): void {
  if (dragOverStatus.value === status) {
    dragOverStatus.value = null;
  }
}

function handleDrop(targetStatus: ContentStatus, event: DragEvent): void {
  dragOverStatus.value = null;
  const droppedId = draggingItemId.value || event.dataTransfer?.getData('text/plain') || null;
  draggingItemId.value = null;

  if (!droppedId) {
    return;
  }

  const existing = props.items.find((item) => item.id === droppedId);
  if (!existing || existing.status === targetStatus) {
    return;
  }

  emit('move-status', { id: droppedId, status: targetStatus });
}
</script>

<template>
  <div class="space-y-3 min-w-0">
    <!-- Mobile Horizontal Stage Tabs -->
    <div
      role="tablist"
      aria-label="Étapes du pipeline"
      class="md:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
    >
      <button
        v-for="col in CONTENT_STATUS_OPTIONS"
        :key="`tab-${col.value}`"
        type="button"
        role="tab"
        :aria-selected="activeMobileStatus === col.value ? 'true' : 'false'"
        :class="[
          'shrink-0 inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full border text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
          activeMobileStatus === col.value
            ? 'bg-primary text-white border-primary'
            : 'bg-surface border-border text-text-muted hover:text-text-primary',
        ]"
        @click="selectMobileStatus(col.value)"
      >
        <span
          :class="[
            'w-2 h-2 rounded-full shrink-0',
            activeMobileStatus === col.value ? 'bg-white' : col.dotClass,
          ]"
          aria-hidden="true"
        />
        <span>{{ col.label }}</span>
        <span
          :class="[
            'font-mono-num text-[11px]',
            activeMobileStatus === col.value ? 'text-white/90' : 'text-text-muted',
          ]"
        >
          ({{ groupedItems[col.value].length }})
        </span>
      </button>
    </div>

    <div
      class="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2.5 min-w-0"
      role="region"
      aria-label="Tableau Kanban du pipeline vidéos"
    >
      <section
        v-for="col in CONTENT_STATUS_OPTIONS"
        :key="col.value"
        :aria-label="`Colonne ${col.label}`"
        :class="[
          'flex-col min-w-0 overflow-hidden rounded-xl border transition-colors duration-150',
          col.value === activeMobileStatus ? 'flex' : 'hidden md:flex',
          dragOverStatus === col.value
            ? 'border-primary bg-primary/5 ring-2 ring-primary/40'
            : 'border-border bg-surface-elevated/45',
        ]"
        @dragover.prevent="handleDragOver(col.value)"
        @dragleave="handleDragLeave(col.value)"
        @drop.prevent="handleDrop(col.value, $event)"
      >
        <header
          class="flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-t-xl bg-surface-elevated border-b border-border"
        >
          <div class="flex items-center gap-1.5 min-w-0">
            <span :class="['w-2 h-2 rounded-full shrink-0', col.dotClass]" aria-hidden="true" />
            <h3 class="font-display text-xs xl:text-sm font-semibold text-text-primary truncate">
              {{ col.label }}
            </h3>
            <span
              class="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-surface border border-border text-[11px] font-mono-num text-text-muted shrink-0"
            >
              {{ groupedItems[col.value].length }}
            </span>
          </div>

          <button
            type="button"
            :aria-label="`Créer une vidéo dans la colonne ${col.label}`"
            class="inline-flex items-center justify-center w-9 h-9 md:w-7 md:h-7 rounded-lg text-text-muted hover:text-primary hover:bg-surface transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            @click="emit('create-in-status', col.value)"
          >
            <Plus class="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div class="flex-1 p-2 space-y-2 min-w-0">
          <EditorialCard
            v-for="item in groupedItems[col.value]"
            :key="item.id"
            :item="item"
            :moving="isMoving(item.id)"
            @open="emit('open', $event)"
            @move-status="emit('move-status', $event)"
            @dragstart-item="handleDragStartItem"
            @dragend-item="handleDragEndItem"
          />

          <div
            v-if="groupedItems[col.value].length === 0"
            class="flex items-center justify-center text-center min-h-[84px] px-2 py-4 rounded-lg border border-dashed border-border/80 text-[11px] text-text-muted"
          >
            Glissez ici ou +
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
