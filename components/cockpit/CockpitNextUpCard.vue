<script setup lang="ts">
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  MapPin,
} from 'lucide-vue-next';
import type {
  CockpitNextPublication,
  CockpitNextShootSession,
} from '#shared/types/cockpit';
import {
  formatLocalShortDateTime,
  formatLocalTime,
  formatUtcShortDateTime,
  formatUtcTime,
  getPlatformMeta,
} from '~/utils/calendar';
import { getLocalDayBadgeParts, getUtcDayBadgeParts } from '~/utils/cockpit';
import { getContentStatusMeta } from '~/utils/editorial';

interface Props {
  publication: CockpitNextPublication | null;
  session: CockpitNextShootSession | null;
}

const props = defineProps<Props>();

const { getPlatformColor } = useSocialSettings();

const platformMeta = computed(() =>
  props.publication ? getPlatformMeta(props.publication.platform) : null,
);
const statusMeta = computed(() =>
  props.publication ? getContentStatusMeta(props.publication.contentStatus) : null,
);
const publicationDotColor = computed<string | undefined>(() =>
  platformMeta.value ? getPlatformColor(platformMeta.value.group) : undefined,
);

const utcBadge = computed(() =>
  props.session ? getUtcDayBadgeParts(props.session.scheduledAt) : null,
);
const localBadge = computed(() =>
  props.session ? getLocalDayBadgeParts(props.session.scheduledAt) : null,
);

const isShootReady = computed<boolean>(() =>
  Boolean(
    props.session &&
      props.session.remainingShotsCount === 0 &&
      props.session.uncheckedGearCount === 0,
  ),
);
</script>

<template>
  <section
    aria-label="Prochaine publication et prochain tournage"
    class="rounded-xl border border-border bg-surface p-5 flex flex-col justify-between gap-5 h-full"
  >
    <!-- Bloc haut : Prochaine publication -->
    <div class="space-y-4">
      <div class="flex items-center justify-between gap-3">
        <p class="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
          Prochaine publication
        </p>

        <NuxtLink
          to="/editorial"
          class="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 px-1 text-xs font-semibold text-text-muted hover:text-primary transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span>Pipeline</span>
          <ArrowUpRight class="w-3.5 h-3.5" aria-hidden="true" />
        </NuxtLink>
      </div>

      <div v-if="!publication" class="py-2 space-y-2">
        <p class="font-display text-base font-bold text-text-primary">
          Aucune publication planifiée
        </p>
        <p class="text-xs text-text-muted">
          Planifiez votre prochain créneau sur vos réseaux actifs.
        </p>
        <div class="pt-1">
          <NuxtLink
            to="/calendar"
            class="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 text-xs font-semibold text-primary hover:underline"
          >
            <span>Ouvrir le planning</span>
            <ArrowUpRight class="w-3.5 h-3.5" aria-hidden="true" />
          </NuxtLink>
        </div>
      </div>

      <div v-else class="space-y-3.5">
        <div class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 flex-wrap">
              <AppBadge
                v-if="platformMeta"
                :variant="platformMeta.badgeVariant"
                :dot-color="publicationDotColor"
                size="sm"
                dot
              >
                {{ platformMeta.label }}
              </AppBadge>
              <span class="inline-flex items-center gap-1 text-xs font-mono-num text-text-muted">
                <CalendarClock class="w-3.5 h-3.5" aria-hidden="true" />
                <ClientOnly>
                  {{ formatLocalShortDateTime(publication.scheduledAt) }}
                  <template #fallback>{{ formatUtcShortDateTime(publication.scheduledAt) }}</template>
                </ClientOnly>
              </span>
            </div>

            <AppBadge v-if="publication.isReady" variant="success" size="sm" dot>
              Prêt à publier
            </AppBadge>
          </div>

          <h2 class="font-display text-lg font-bold text-text-primary leading-snug line-clamp-2 min-w-0 max-w-full break-words">
            {{ publication.contentTitle }}
          </h2>

          <p v-if="statusMeta" class="text-xs text-text-muted">
            Statut pipeline :
            <span class="font-medium text-text-primary">{{ statusMeta.label }}</span>
          </p>
        </div>

        <div
          v-if="publication.isReady"
          class="rounded-lg border border-success/30 bg-success/10 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-[#15803D] dark:text-[#4ADE80]"
        >
          <CheckCircle2 class="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Tous les éléments sont prêts pour la mise en ligne.</span>
        </div>

        <div
          v-else
          class="rounded-lg border border-warning/35 bg-warning/10 px-3.5 py-2.5 space-y-1.5"
        >
          <p class="text-[11px] font-semibold uppercase tracking-wider text-[#B45309] dark:text-[#FBBF24]">
            Reste à finaliser
          </p>
          <ul class="space-y-1">
            <li
              v-for="missing in publication.missingItems"
              :key="missing"
              class="flex items-center gap-1.5 text-xs text-text-primary"
            >
              <AlertCircle
                class="w-3.5 h-3.5 text-[#B45309] dark:text-[#FBBF24] shrink-0"
                aria-hidden="true"
              />
              <span>{{ missing }}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <!-- Bloc bas : Prochain tournage -->
    <div class="pt-5 border-t border-border space-y-4">
      <div class="flex items-center justify-between gap-3">
        <p class="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
          Prochain tournage
        </p>

        <NuxtLink
          to="/rushes"
          class="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 px-1 text-xs font-semibold text-text-muted hover:text-primary transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span>Tournages</span>
          <ArrowUpRight class="w-3.5 h-3.5" aria-hidden="true" />
        </NuxtLink>
      </div>

      <div v-if="!session" class="py-2 space-y-2">
        <p class="font-display text-base font-bold text-text-primary">
          Aucun tournage planifié
        </p>
        <p class="text-xs text-text-muted">
          Préparez votre prochaine session sur piste avec shot list et check-list matériel.
        </p>
        <div class="pt-1">
          <NuxtLink
            to="/rushes"
            class="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 text-xs font-semibold text-primary hover:underline"
          >
            <span>Planifier une séance</span>
            <ArrowUpRight class="w-3.5 h-3.5" aria-hidden="true" />
          </NuxtLink>
        </div>
      </div>

      <div v-else class="space-y-4">
        <div class="flex items-start gap-3.5">
          <div
            class="w-14 h-14 rounded-xl bg-surface-elevated border border-border flex flex-col items-center justify-center shrink-0"
          >
            <ClientOnly>
              <span class="font-mono-num text-xl font-bold text-text-primary leading-none">
                {{ localBadge?.day }}
              </span>
              <span class="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary leading-none">
                {{ localBadge?.monthShort }}
              </span>
              <template #fallback>
                <span class="font-mono-num text-xl font-bold text-text-primary leading-none">
                  {{ utcBadge?.day }}
                </span>
                <span class="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary leading-none">
                  {{ utcBadge?.monthShort }}
                </span>
              </template>
            </ClientOnly>
          </div>

          <div class="min-w-0 flex-1 space-y-1">
            <h2 class="font-display text-base sm:text-lg font-bold text-text-primary leading-snug line-clamp-2 min-w-0 max-w-full break-words">
              {{ session.title }}
            </h2>

            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted min-w-0">
              <span class="font-mono-num shrink-0">
                <ClientOnly>
                  {{ formatLocalTime(session.scheduledAt) }}
                  <template #fallback>{{ formatUtcTime(session.scheduledAt) }}</template>
                </ClientOnly>
              </span>
              <span v-if="session.location" class="inline-flex items-center gap-1 min-w-0 max-w-full">
                <MapPin class="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                <span class="min-w-0 max-w-full break-words">{{ session.location }}</span>
              </span>
            </div>

            <p
              v-if="isShootReady"
              class="pt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] dark:text-[#4ADE80]"
            >
              <CheckCircle2 class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Tout est prêt</span>
            </p>
            <p v-else class="pt-1 text-xs font-mono-num text-text-muted">
              {{ session.remainingShotsCount }} plan(s) · {{ session.uncheckedGearCount }} matos manquant
            </p>
          </div>
        </div>

        <AppButton variant="primary" size="md" block :to="`/rushes/${session.id}`">
          <span>Ouvrir Mode Terrain</span>
          <template #icon-right>
            <ArrowRight class="w-4 h-4" aria-hidden="true" />
          </template>
        </AppButton>
      </div>
    </div>
  </section>
</template>
