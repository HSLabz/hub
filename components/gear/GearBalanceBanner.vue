<script setup lang="ts">
import { ArrowRight, CheckCircle2, PackageCheck, Scale, ShoppingBag, Tag } from 'lucide-vue-next';
import type { GearBudgetSummary } from '#shared/types/gear';
import { formatCentsToEur } from '~/utils/gear';

interface Props {
  summary: GearBudgetSummary;
  currentUserId?: string | null;
}

const props = withDefaults(defineProps<Props>(), {
  currentUserId: null,
});

function getNetBalanceColorClass(netBalanceCents: number): string {
  if (netBalanceCents > 0) {
    return 'text-success';
  }
  if (netBalanceCents < 0) {
    return 'text-warning';
  }
  return 'text-text-muted';
}
</script>

<template>
  <section aria-label="Synthèse budgétaire et balance du duo" class="space-y-4">
    <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <AppCard padding="md">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium uppercase tracking-wider text-text-muted">
            Matos Possédé
          </span>
          <PackageCheck class="w-4 h-4 text-success shrink-0" aria-hidden="true" />
        </div>
        <p class="mt-2 font-mono-num text-2xl font-bold text-text-primary">
          {{ formatCentsToEur(props.summary.ownedTotalCents) }}
        </p>
        <p class="mt-1 text-xs text-text-muted font-mono-num">
          {{ props.summary.ownedCount }}
          {{ props.summary.ownedCount > 1 ? 'équipements actifs' : 'équipement actif' }}
        </p>
      </AppCard>

      <AppCard padding="md">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium uppercase tracking-wider text-text-muted">
            Wishlist Prévue
          </span>
          <ShoppingBag class="w-4 h-4 text-warning shrink-0" aria-hidden="true" />
        </div>
        <p class="mt-2 font-mono-num text-2xl font-bold text-text-primary">
          {{ formatCentsToEur(props.summary.wishlistTotalCents) }}
        </p>
        <p class="mt-1 text-xs text-text-muted font-mono-num">
          {{ props.summary.wishlistCount }}
          {{ props.summary.wishlistCount > 1 ? 'achats envisagés' : 'achat envisagé' }}
        </p>
      </AppCard>

      <AppCard padding="md">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium uppercase tracking-wider text-text-muted">
            Matos Vendu
          </span>
          <Tag class="w-4 h-4 text-text-muted shrink-0" aria-hidden="true" />
        </div>
        <p class="mt-2 font-mono-num text-2xl font-bold text-text-primary">
          {{ formatCentsToEur(props.summary.soldTotalCents) }}
        </p>
        <p class="mt-1 text-xs text-text-muted font-mono-num">
          {{ props.summary.soldCount }}
          {{ props.summary.soldCount > 1 ? 'équipements cédés' : 'équipement cédé' }}
        </p>
      </AppCard>

      <AppCard
        padding="md"
        :class="
          props.summary.settlement
            ? 'border-primary/45 bg-primary/5'
            : 'border-success/35 bg-success/5'
        "
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium uppercase tracking-wider text-text-muted">
            Balance du Duo
          </span>
          <Scale
            v-if="props.summary.settlement"
            class="w-4 h-4 text-primary shrink-0"
            aria-hidden="true"
          />
          <CheckCircle2 v-else class="w-4 h-4 text-success shrink-0" aria-hidden="true" />
        </div>

        <template v-if="props.summary.settlement">
          <p class="mt-2 font-mono-num text-2xl font-bold text-primary">
            {{ formatCentsToEur(props.summary.settlement.amountCents) }}
          </p>
          <p class="mt-1 text-xs font-medium text-text-primary flex items-center gap-1.5 flex-wrap">
            <span class="inline-flex items-center gap-1">
              <span
                class="w-2 h-2 rounded-full shrink-0"
                :style="{ backgroundColor: props.summary.settlement.fromUser.avatarColor }"
                aria-hidden="true"
              />
              <span>{{ props.summary.settlement.fromUser.name }}</span>
            </span>
            <ArrowRight class="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
            <span class="inline-flex items-center gap-1">
              <span
                class="w-2 h-2 rounded-full shrink-0"
                :style="{ backgroundColor: props.summary.settlement.toUser.avatarColor }"
                aria-hidden="true"
              />
              <span>{{ props.summary.settlement.toUser.name }}</span>
            </span>
          </p>
        </template>

        <template v-else>
          <p class="mt-2 font-mono-num text-2xl font-bold text-success">0,00 €</p>
          <p class="mt-1 text-xs text-text-muted">Comptes du duo équilibrés</p>
        </template>
      </AppCard>
    </div>

    <div
      v-if="props.summary.memberBalances.length > 0"
      class="grid grid-cols-1 md:grid-cols-2 gap-3"
    >
      <div
        v-for="member in props.summary.memberBalances"
        :key="member.user.id"
        class="rounded-xl border border-border bg-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <span
            class="w-3 h-3 rounded-full shrink-0"
            :style="{ backgroundColor: member.user.avatarColor }"
            aria-hidden="true"
          />
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="text-sm font-semibold text-text-primary truncate">
                {{ member.user.name }}
              </span>
              <AppBadge v-if="member.user.id === props.currentUserId" variant="primary" size="sm">
                Vous
              </AppBadge>
            </div>
            <p class="text-xs text-text-muted font-mono-num">
              Payé : {{ formatCentsToEur(member.paidCents) }} · Part :
              {{ formatCentsToEur(member.shareCents) }}
            </p>
          </div>
        </div>

        <div class="sm:text-right">
          <span class="block text-[11px] uppercase tracking-wider text-text-muted">
            Solde net
          </span>
          <span
            :class="[
              'font-mono-num text-sm font-bold',
              getNetBalanceColorClass(member.netBalanceCents),
            ]"
          >
            {{ formatCentsToEur(member.netBalanceCents, { signed: true }) }}
          </span>
        </div>
      </div>
    </div>
  </section>
</template>
