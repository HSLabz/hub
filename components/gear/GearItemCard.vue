<script setup lang="ts">
import { Calendar, CheckCircle2, ExternalLink, Pencil } from 'lucide-vue-next';
import type { GearItem } from '#shared/types/gear';
import {
  computePayerSharePreview,
  formatCentsToEur,
  getGearCategoryMeta,
  getGearShareModeMeta,
  getGearStatusMeta,
} from '~/utils/gear';
import { formatLocalShortDate, formatUtcShortDate } from '~/utils/goals';

interface Props {
  item: GearItem;
  busy?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  busy: false,
});

interface Emits {
  (e: 'edit', item: GearItem): void;
  (e: 'mark-owned', item: GearItem): void;
}

const emit = defineEmits<Emits>();

const statusMeta = computed(() => getGearStatusMeta(props.item.status));
const categoryMeta = computed(() => getGearCategoryMeta(props.item.category));
const shareModeMeta = computed(() => getGearShareModeMeta(props.item.shareMode));
const sharePreview = computed(() =>
  computePayerSharePreview(
    props.item.priceCents,
    props.item.shareMode,
    props.item.payerSharePercent,
  ),
);
</script>

<template>
  <AppCard interactive padding="md" class="flex flex-col justify-between h-full">
    <div class="space-y-3.5">
      <div class="flex items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <AppBadge :variant="statusMeta.badgeVariant" size="sm" dot>
            {{ statusMeta.label }}
          </AppBadge>
          <span class="text-xs font-medium text-text-muted">
            {{ categoryMeta.label }}
          </span>
        </div>

        <AppButton
          variant="ghost"
          size="sm"
          icon-only
          :disabled="busy"
          :aria-label="`Modifier ${item.name}`"
          @click="emit('edit', item)"
        >
          <Pencil class="w-4 h-4" aria-hidden="true" />
        </AppButton>
      </div>

      <div class="flex items-baseline justify-between gap-3 min-w-0">
        <button
          type="button"
          class="text-left min-w-0 break-words font-display text-base font-bold text-text-primary hover:text-primary transition-colors line-clamp-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          @click="emit('edit', item)"
        >
          {{ item.name }}
        </button>

        <span class="font-mono-num text-lg font-bold text-text-primary shrink-0">
          {{ formatCentsToEur(item.priceCents) }}
        </span>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted min-w-0">
        <div v-if="item.paidByUser" class="inline-flex items-center gap-1.5 min-w-0">
          <span
            class="w-2.5 h-2.5 rounded-full shrink-0"
            :style="{ backgroundColor: item.paidByUser.avatarColor }"
            aria-hidden="true"
          />
          <span class="text-text-primary font-medium truncate">
            Payé par {{ item.paidByUser.name }}
          </span>
        </div>
        <span v-else class="text-text-muted/80 min-w-0">Payeur non renseigné</span>

        <span v-if="item.purchasedAt" class="inline-flex items-center gap-1 font-mono-num min-w-0">
          <Calendar class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <ClientOnly>
            {{ formatLocalShortDate(item.purchasedAt) }}
            <template #fallback>{{ formatUtcShortDate(item.purchasedAt) }}</template>
          </ClientOnly>
        </span>
      </div>

      <div
        v-if="item.priceCents > 0"
        class="px-3 py-2 rounded-lg bg-surface-elevated border border-border flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-muted font-mono-num"
      >
        <span>
          {{
            item.shareMode === 'CUSTOM'
              ? `${shareModeMeta.shortLabel} ${sharePreview.effectivePercent}%`
              : shareModeMeta.shortLabel
          }}
          · Payeur : {{ formatCentsToEur(sharePreview.payerShareCents) }}
        </span>
        <span>Duo : {{ formatCentsToEur(sharePreview.otherShareCents) }}</span>
      </div>

      <p v-if="item.notes" class="text-xs text-text-muted line-clamp-2 min-w-0 break-words">
        {{ item.notes }}
      </p>
    </div>

    <template v-if="item.purchaseUrl || item.status === 'WISHLIST'" #footer>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <a
          v-if="item.purchaseUrl"
          :href="item.purchaseUrl"
          target="_blank"
          rel="noopener noreferrer"
          :aria-label="`Voir la fiche produit de ${item.name}`"
          class="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
        >
          <ExternalLink class="w-3.5 h-3.5" aria-hidden="true" />
          <span>Lien produit</span>
        </a>
        <span v-else />

        <AppButton
          v-if="item.status === 'WISHLIST'"
          variant="primary"
          size="sm"
          :loading="busy"
          @click="emit('mark-owned', item)"
        >
          <template #icon-left>
            <CheckCircle2 class="w-3.5 h-3.5" aria-hidden="true" />
          </template>
          <span>Marquer acheté</span>
        </AppButton>
      </div>
    </template>
  </AppCard>
</template>
