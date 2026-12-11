<script setup lang="ts">
import { Calendar, Clapperboard, ExternalLink, Eye } from 'lucide-vue-next';
import type { ContentItem, ContentStatus } from '#shared/types/editorial';
import {
  CONTENT_STATUS_OPTIONS,
  getContentFormatMeta,
  getContentPillarMeta,
  getContentPriorityMeta,
} from '~/utils/editorial';
import { getMetricPlatformMeta } from '~/utils/goals';

interface Props {
  items: readonly ContentItem[];
  movingIds: readonly string[];
}

const props = defineProps<Props>();

interface Emits {
  (e: 'open', item: ContentItem): void;
  (e: 'move-status', payload: { id: string; status: ContentStatus }): void;
}

const emit = defineEmits<Emits>();

const { getPlatformColor } = useSocialSettings();

function isMoving(id: string): boolean {
  return props.movingIds.includes(id);
}

function handleStatusChange(item: ContentItem, event: Event): void {
  const target = event.target as HTMLSelectElement;
  const nextStatus = target.value as ContentStatus;
  if (nextStatus && nextStatus !== item.status) {
    emit('move-status', { id: item.id, status: nextStatus });
  }
}
</script>

<template>
  <div class="space-y-3">
    <div class="hidden md:block rounded-xl border border-border bg-surface overflow-x-auto">
      <table class="w-full text-left border-collapse">
        <thead>
          <tr class="border-b border-border bg-surface-elevated text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            <th class="px-4 py-3">Vidéo</th>
            <th class="px-3 py-3">Pilier</th>
            <th class="px-3 py-3">Format</th>
            <th class="px-3 py-3">Statut</th>
            <th class="px-3 py-3">Priorité</th>
            <th class="px-3 py-3">Assigné</th>
            <th class="px-3 py-3 text-right">Liens</th>
            <th class="px-4 py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border text-sm">
          <tr
            v-for="item in items"
            :key="item.id"
            class="hover:bg-surface-elevated/45 transition-colors"
          >
            <td class="px-4 py-3 max-w-[300px]">
              <button
                type="button"
                class="text-left font-medium text-text-primary hover:text-primary transition-colors line-clamp-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                @click="emit('open', item)"
              >
                {{ item.title }}
              </button>
              <p v-if="item.hook" class="text-xs text-text-muted truncate mt-0.5">
                {{ item.hook }}
              </p>
              <div v-if="item.targetPlatforms.length > 0" class="flex items-center gap-1 flex-wrap mt-1">
                <AppBadge
                  v-for="platform in item.targetPlatforms"
                  :key="platform"
                  :variant="getMetricPlatformMeta(platform).badgeVariant"
                  :dot-color="getPlatformColor(platform)"
                  size="sm"
                  dot
                >
                  {{ getMetricPlatformMeta(platform).shortLabel }}
                </AppBadge>
              </div>
            </td>

            <td class="px-3 py-3 whitespace-nowrap">
              <AppBadge :variant="getContentPillarMeta(item.pillar).badgeVariant" size="sm">
                {{ getContentPillarMeta(item.pillar).label }}
              </AppBadge>
            </td>

            <td class="px-3 py-3 whitespace-nowrap">
              <AppBadge :variant="getContentFormatMeta(item.format).badgeVariant" size="sm">
                {{ getContentFormatMeta(item.format).shortLabel }}
              </AppBadge>
            </td>

            <td class="px-3 py-3 whitespace-nowrap">
              <select
                :value="item.status"
                :disabled="isMoving(item.id)"
                :aria-label="`Statut de ${item.title}`"
                class="min-h-[34px] px-2.5 py-1 rounded-lg border border-border bg-surface-elevated text-xs font-medium text-text-primary focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
                @change="handleStatusChange(item, $event)"
              >
                <option v-for="opt in CONTENT_STATUS_OPTIONS" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </option>
              </select>
            </td>

            <td class="px-3 py-3 whitespace-nowrap">
              <AppBadge :variant="getContentPriorityMeta(item.priority).badgeVariant" size="sm">
                {{ getContentPriorityMeta(item.priority).label }}
              </AppBadge>
            </td>

            <td class="px-3 py-3 whitespace-nowrap">
              <div v-if="item.assignee" class="inline-flex items-center gap-2">
                <span
                  class="w-2.5 h-2.5 rounded-full shrink-0"
                  :style="{ backgroundColor: item.assignee.avatarColor }"
                  aria-hidden="true"
                />
                <span class="text-xs font-medium text-text-primary">{{ item.assignee.name }}</span>
              </div>
              <span v-else class="text-xs text-text-muted">Non assigné</span>
            </td>

            <td class="px-3 py-3 whitespace-nowrap text-right">
              <div class="inline-flex items-center gap-2.5 text-xs text-text-muted font-mono-num">
                <span class="inline-flex items-center gap-1" :title="`${item.slotsCount} créneau(x)`">
                  <Calendar class="w-3.5 h-3.5" aria-hidden="true" />
                  {{ item.slotsCount }}
                </span>
                <span class="inline-flex items-center gap-1" :title="`${item.shotsCount} plan(s)`">
                  <Clapperboard class="w-3.5 h-3.5" aria-hidden="true" />
                  {{ item.shotsCount }}
                </span>
                <a
                  v-if="item.rushLink"
                  :href="item.rushLink"
                  target="_blank"
                  rel="noopener noreferrer"
                  :aria-label="`Lien rushs externe de ${item.title}`"
                  class="text-primary hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                >
                  <ExternalLink class="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </td>

            <td class="px-4 py-3 whitespace-nowrap text-right">
              <AppButton
                variant="outline"
                size="sm"
                :aria-label="`Ouvrir la fiche de ${item.title}`"
                @click="emit('open', item)"
              >
                <template #icon-left>
                  <Eye class="w-3.5 h-3.5" aria-hidden="true" />
                </template>
                <span>Ouvrir</span>
              </AppButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="grid grid-cols-1 gap-3 md:hidden">
      <article
        v-for="item in items"
        :key="item.id"
        class="min-w-0 overflow-hidden rounded-xl border border-border bg-surface p-4 space-y-3"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-1.5 flex-wrap">
            <AppBadge :variant="getContentPillarMeta(item.pillar).badgeVariant" size="sm">
              {{ getContentPillarMeta(item.pillar).label }}
            </AppBadge>
            <AppBadge :variant="getContentFormatMeta(item.format).badgeVariant" size="sm">
              {{ getContentFormatMeta(item.format).shortLabel }}
            </AppBadge>
            <AppBadge :variant="getContentPriorityMeta(item.priority).badgeVariant" size="sm">
              {{ getContentPriorityMeta(item.priority).label }}
            </AppBadge>
            <AppBadge
              v-for="platform in item.targetPlatforms"
              :key="platform"
              :variant="getMetricPlatformMeta(platform).badgeVariant"
              :dot-color="getPlatformColor(platform)"
              size="sm"
              dot
            >
              {{ getMetricPlatformMeta(platform).shortLabel }}
            </AppBadge>
          </div>
          <span v-if="item.assignee" class="inline-flex items-center gap-1.5 text-xs font-medium text-text-primary">
            <span
              class="w-2.5 h-2.5 rounded-full shrink-0"
              :style="{ backgroundColor: item.assignee.avatarColor }"
              aria-hidden="true"
            />
            {{ item.assignee.name }}
          </span>
          <span v-else class="text-xs text-text-muted">Non assigné</span>
        </div>

        <button
          type="button"
          class="w-full min-w-0 text-left font-display text-base font-semibold text-text-primary hover:text-primary transition-colors break-words [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          @click="emit('open', item)"
        >
          {{ item.title }}
        </button>

        <p v-if="item.hook" class="text-xs text-text-muted line-clamp-2 break-words">
          « {{ item.hook }} »
        </p>

        <div class="flex items-center gap-2 pt-2 border-t border-border min-w-0">
          <select
            :value="item.status"
            :disabled="isMoving(item.id)"
            :aria-label="`Statut de ${item.title}`"
            class="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-lg border border-border bg-surface-elevated text-base sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
            @change="handleStatusChange(item, $event)"
          >
            <option v-for="opt in CONTENT_STATUS_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>

          <AppButton variant="outline" size="md" @click="emit('open', item)">
            Ouvrir
          </AppButton>
        </div>
      </article>
    </div>
  </div>
</template>
