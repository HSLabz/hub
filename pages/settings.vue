<script setup lang="ts">
import { Check, Info, RotateCcw, SlidersHorizontal } from 'lucide-vue-next';
import type { MetricPlatform } from '#shared/types/goals';
import {
  HEX_COLOR_REGEX,
  SOCIAL_NETWORK_DEFAULT_COLOR_MAP,
  updateSocialNetworkSettingSchema,
  type SocialNetworkSetting,
} from '#shared/types/settings';
import { normalizeApiError } from '~/utils/api-error';
import { getMetricPlatformMeta } from '~/utils/goals';

useSeoMeta({
  title: 'Paramètres',
  description: 'Configurez les réseaux sociaux actifs et leurs couleurs d’affichage.',
});

type SettingsViewState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; items: readonly SocialNetworkSetting[] };

const PLATFORM_DESCRIPTIONS: Record<MetricPlatform, string> = {
  INSTAGRAM: 'Reels, Posts carrousel et suivi d’abonnés Instagram.',
  TIKTOK: 'Vidéos courtes, cadence hebdomadaire et relevés TikTok.',
  YOUTUBE: 'Shorts, formats longs et suivi d’abonnés YouTube.',
};

const socialSettings = useSocialSettings();
const toast = useToast();

const isRetrying = ref<boolean>(false);
const togglingPlatform = ref<MetricPlatform | null>(null);
const savingColorPlatform = ref<MetricPlatform | null>(null);
const resettingPlatform = ref<MetricPlatform | null>(null);

const draftColors = reactive<Record<MetricPlatform, string>>({
  INSTAGRAM: SOCIAL_NETWORK_DEFAULT_COLOR_MAP.INSTAGRAM,
  TIKTOK: SOCIAL_NETWORK_DEFAULT_COLOR_MAP.TIKTOK,
  YOUTUBE: SOCIAL_NETWORK_DEFAULT_COLOR_MAP.YOUTUBE,
});

const colorErrors = reactive<Partial<Record<MetricPlatform, string>>>({});

const {
  status: asyncStatus,
  error: asyncError,
  refresh,
} = await useAsyncData(
  'social-network-settings',
  () => socialSettings.fetchSocialSettings(true),
  { lazy: true },
);

const draftsInitialized = ref<boolean>(false);

function syncDraftsFromSettings(
  items: readonly SocialNetworkSetting[],
  previousItems?: readonly SocialNetworkSetting[],
): void {
  const prevByPlatform = new Map(
    (previousItems ?? []).map((item) => [item.platform, item.colorHex.toUpperCase()]),
  );

  for (const item of items) {
    const nextHex = item.colorHex.toUpperCase();
    const prevHex = prevByPlatform.get(item.platform);
    if (!draftsInitialized.value || (prevHex !== undefined && prevHex !== nextHex)) {
      draftColors[item.platform] = nextHex;
      colorErrors[item.platform] = undefined;
    }
  }

  if (items.length > 0) {
    draftsInitialized.value = true;
  }
}

watch(
  () => socialSettings.settings.value,
  (items, prevItems) => {
    syncDraftsFromSettings(items, prevItems);
  },
  { immediate: true },
);

const viewState = computed<SettingsViewState>(() => {
  if (asyncStatus.value === 'pending' || asyncStatus.value === 'idle') {
    return { status: 'loading' };
  }

  if (asyncStatus.value === 'error' || asyncError.value) {
    return {
      status: 'error',
      message: asyncError.value
        ? normalizeApiError(asyncError.value).message
        : 'Impossible de charger les paramètres des réseaux sociaux.',
    };
  }

  return {
    status: 'success',
    items: socialSettings.settings.value,
  };
});

function isPlatformBusy(platform: MetricPlatform): boolean {
  return (
    togglingPlatform.value === platform ||
    savingColorPlatform.value === platform ||
    resettingPlatform.value === platform
  );
}

function getPickerHexValue(platform: MetricPlatform, fallbackHex: string): string {
  const candidate = draftColors[platform].trim();
  return HEX_COLOR_REGEX.test(candidate) ? candidate : fallbackHex;
}

function validateColorDraft(platform: MetricPlatform): string | null {
  const parsed = updateSocialNetworkSettingSchema.safeParse({
    colorHex: draftColors[platform],
  });
  if (!parsed.success || !parsed.data.colorHex) {
    const issue = parsed.success
      ? 'Format de couleur hexadécimal invalide (#RRGGBB attendu)'
      : parsed.error.issues[0]?.message ?? 'Format de couleur invalide';
    colorErrors[platform] = issue;
    return null;
  }
  colorErrors[platform] = undefined;
  return parsed.data.colorHex;
}

function handleColorPickerInput(platform: MetricPlatform, event: Event): void {
  const target = event.target as HTMLInputElement | null;
  if (!target) {
    return;
  }
  draftColors[platform] = target.value.toUpperCase();
  colorErrors[platform] = undefined;
}

function handleHexTextInput(platform: MetricPlatform): void {
  draftColors[platform] = draftColors[platform].toUpperCase();
  if (colorErrors[platform]) {
    validateColorDraft(platform);
  }
}

function isColorDirty(setting: SocialNetworkSetting): boolean {
  return draftColors[setting.platform].trim().toUpperCase() !== setting.colorHex.toUpperCase();
}

function isDefaultColor(setting: SocialNetworkSetting): boolean {
  const defaultHex = SOCIAL_NETWORK_DEFAULT_COLOR_MAP[setting.platform];
  return (
    setting.colorHex.toUpperCase() === defaultHex &&
    draftColors[setting.platform].trim().toUpperCase() === defaultHex
  );
}

async function refreshDependentPages(): Promise<void> {
  await refreshNuxtData(['cockpit-summary', 'goals-page-data', 'calendar-page-data']);
}

async function handleRetry(): Promise<void> {
  if (isRetrying.value) {
    return;
  }
  isRetrying.value = true;
  try {
    await refresh();
  } finally {
    isRetrying.value = false;
  }
}

async function handleTogglePlatform(setting: SocialNetworkSetting): Promise<void> {
  if (isPlatformBusy(setting.platform)) {
    return;
  }

  const nextEnabled = !setting.enabled;
  const parsed = updateSocialNetworkSettingSchema.safeParse({ enabled: nextEnabled });
  if (!parsed.success) {
    toast.error(parsed.error.issues[0]?.message ?? 'Valeur invalide.');
    return;
  }

  const label = getMetricPlatformMeta(setting.platform).label;
  togglingPlatform.value = setting.platform;
  try {
    await socialSettings.updateSocialSetting(setting.platform, parsed.data);
    await refreshDependentPages();
    toast.success(
      nextEnabled
        ? `${label} activé et affiché dans l’application.`
        : `${label} masqué (données conservées sans perte).`,
    );
  } catch (error: unknown) {
    toast.error(normalizeApiError(error).message);
  } finally {
    togglingPlatform.value = null;
  }
}

async function handleSaveColor(setting: SocialNetworkSetting): Promise<void> {
  if (isPlatformBusy(setting.platform)) {
    return;
  }

  const normalizedHex = validateColorDraft(setting.platform);
  if (!normalizedHex) {
    return;
  }

  draftColors[setting.platform] = normalizedHex;
  if (normalizedHex === setting.colorHex.toUpperCase()) {
    return;
  }

  savingColorPlatform.value = setting.platform;
  try {
    await socialSettings.updateSocialSetting(setting.platform, { colorHex: normalizedHex });
    await refreshDependentPages();
    toast.success(`Couleur ${getMetricPlatformMeta(setting.platform).label} mise à jour.`);
  } catch (error: unknown) {
    colorErrors[setting.platform] = normalizeApiError(error).message;
  } finally {
    savingColorPlatform.value = null;
  }
}

async function handleResetColor(setting: SocialNetworkSetting): Promise<void> {
  if (isPlatformBusy(setting.platform)) {
    return;
  }

  const defaultHex = SOCIAL_NETWORK_DEFAULT_COLOR_MAP[setting.platform];
  draftColors[setting.platform] = defaultHex;
  colorErrors[setting.platform] = undefined;

  if (setting.colorHex.toUpperCase() === defaultHex) {
    return;
  }

  resettingPlatform.value = setting.platform;
  try {
    await socialSettings.updateSocialSetting(setting.platform, { colorHex: defaultHex });
    await refreshDependentPages();
    toast.success(`Couleur ${getMetricPlatformMeta(setting.platform).label} réinitialisée.`);
  } catch (error: unknown) {
    toast.error(normalizeApiError(error).message);
  } finally {
    resettingPlatform.value = null;
  }
}
</script>

<template>
  <div class="space-y-6">
    <section
      aria-label="En-tête des paramètres"
      class="rounded-xl border border-border bg-surface p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
    >
      <div class="space-y-1">
        <div class="flex items-center gap-2">
          <SlidersHorizontal class="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          <h1 class="font-display text-lg sm:text-xl font-bold text-text-primary">
            Paramètres des réseaux sociaux
          </h1>
        </div>
        <p class="text-xs sm:text-sm text-text-muted">
          Activez vos réseaux actifs et personnalisez leur code couleur dans le Cockpit, les Objectifs et le Planning.
        </p>
      </div>

      <span class="font-mono-num text-xs text-text-muted shrink-0">
        {{ socialSettings.enabledPlatforms.value.length }} / 3 actifs
      </span>
    </section>

    <div
      class="rounded-xl border border-border bg-surface-elevated/60 px-4 py-3 flex items-start gap-2.5 text-xs text-text-muted"
    >
      <Info class="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
      <p>
        Désactiver un réseau le masque du Cockpit, des métriques agrégées et des filtres sans supprimer vos relevés, objectifs ou créneaux existants. Vous pouvez le réactiver à tout moment sans perte.
      </p>
    </div>

    <div
      v-if="viewState.status === 'loading'"
      class="grid grid-cols-1 lg:grid-cols-3 gap-4"
      aria-label="Chargement des paramètres des réseaux sociaux"
    >
      <AppSkeleton v-for="idx in 3" :key="idx" variant="card" height="240px" />
    </div>

    <AppErrorState
      v-else-if="viewState.status === 'error'"
      title="Impossible de charger les paramètres"
      :message="viewState.message"
      :retrying="isRetrying"
      @retry="handleRetry"
    />

    <div v-else class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <AppCard
        v-for="setting in viewState.items"
        :key="setting.platform"
        padding="md"
        :class="[
          'flex flex-col justify-between gap-5 transition-opacity',
          !setting.enabled ? 'opacity-85' : '',
        ]"
      >
        <div class="space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-2.5">
            <div class="space-y-1.5 min-w-0 flex-1 basis-44">
              <AppBadge
                :variant="getMetricPlatformMeta(setting.platform).badgeVariant"
                :dot-color="getPickerHexValue(setting.platform, setting.colorHex)"
                size="md"
                dot
              >
                {{ getMetricPlatformMeta(setting.platform).label }}
              </AppBadge>
              <p class="text-xs text-text-muted">
                {{ PLATFORM_DESCRIPTIONS[setting.platform] }}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              :aria-checked="setting.enabled"
              :aria-label="`Activer ou désactiver ${getMetricPlatformMeta(setting.platform).label}`"
              :disabled="isPlatformBusy(setting.platform)"
              class="inline-flex items-center gap-2 min-h-[44px] px-2 -mr-2 rounded-lg shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              @click="handleTogglePlatform(setting)"
            >
              <span
                class="text-xs font-semibold"
                :class="setting.enabled ? 'text-text-primary' : 'text-text-muted'"
              >
                {{ setting.enabled ? 'Actif' : 'Masqué' }}
              </span>
              <span
                :class="[
                  'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors',
                  setting.enabled
                    ? 'bg-primary border-primary'
                    : 'bg-surface-elevated border-border',
                ]"
                aria-hidden="true"
              >
                <span
                  :class="[
                    'inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform',
                    setting.enabled ? 'translate-x-5' : 'translate-x-1',
                  ]"
                />
              </span>
            </button>
          </div>

          <form
            class="space-y-3 pt-3 border-t border-border/80"
            novalidate
            @submit.prevent="handleSaveColor(setting)"
          >
            <div class="space-y-1.5">
              <label
                :for="`color-hex-${setting.platform}`"
                class="block text-xs font-semibold uppercase tracking-wider text-text-muted"
              >
                Couleur du réseau (#RRGGBB)
              </label>

              <div class="flex items-center gap-2.5">
                <label :for="`color-picker-${setting.platform}`" class="sr-only">
                  Sélecteur visuel de couleur pour {{ getMetricPlatformMeta(setting.platform).label }}
                </label>
                <input
                  :id="`color-picker-${setting.platform}`"
                  type="color"
                  :value="getPickerHexValue(setting.platform, setting.colorHex)"
                  :disabled="isPlatformBusy(setting.platform)"
                  class="h-11 w-12 min-h-[44px] p-1 rounded-lg border border-border bg-surface-elevated cursor-pointer shrink-0 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-primary"
                  @input="handleColorPickerInput(setting.platform, $event)"
                />

                <input
                  :id="`color-hex-${setting.platform}`"
                  v-model="draftColors[setting.platform]"
                  type="text"
                  maxlength="7"
                  placeholder="#E1306C"
                  autocomplete="off"
                  spellcheck="false"
                  :disabled="isPlatformBusy(setting.platform)"
                  :aria-invalid="colorErrors[setting.platform] ? 'true' : undefined"
                  :aria-describedby="
                    colorErrors[setting.platform] ? `color-error-${setting.platform}` : undefined
                  "
                  :class="[
                    'flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-lg border bg-surface-elevated font-mono-num text-base sm:text-sm uppercase text-text-primary focus:outline-none focus:ring-2 focus:ring-primary',
                    colorErrors[setting.platform]
                      ? 'border-error focus:ring-error'
                      : 'border-border',
                  ]"
                  @input="handleHexTextInput(setting.platform)"
                />
              </div>

              <p
                v-if="colorErrors[setting.platform]"
                :id="`color-error-${setting.platform}`"
                role="alert"
                class="text-xs text-error"
              >
                {{ colorErrors[setting.platform] }}
              </p>
            </div>

            <div class="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 pt-1">
              <AppButton
                type="submit"
                variant="primary"
                size="md"
                class="w-full sm:w-auto sm:flex-1 sm:min-w-[120px]"
                :loading="savingColorPlatform === setting.platform"
                :disabled="!isColorDirty(setting) || isPlatformBusy(setting.platform)"
              >
                <template #icon-left>
                  <Check class="w-4 h-4" aria-hidden="true" />
                </template>
                <span>Appliquer</span>
              </AppButton>

              <AppButton
                type="button"
                variant="outline"
                size="md"
                class="w-full sm:w-auto"
                :loading="resettingPlatform === setting.platform"
                :disabled="isDefaultColor(setting) || isPlatformBusy(setting.platform)"
                @click="handleResetColor(setting)"
              >
                <template #icon-left>
                  <RotateCcw class="w-4 h-4" aria-hidden="true" />
                </template>
                <span>Réinitialiser</span>
              </AppButton>
            </div>
          </form>
        </div>

        <div class="pt-3 border-t border-border/70 flex items-center justify-between gap-2 text-[11px] text-text-muted">
          <span>Couleur par défaut :</span>
          <span class="inline-flex items-center gap-1.5 font-mono-num">
            <span
              class="w-2.5 h-2.5 rounded-full border border-border"
              :style="{ backgroundColor: SOCIAL_NETWORK_DEFAULT_COLOR_MAP[setting.platform] }"
              aria-hidden="true"
            />
            <span>{{ SOCIAL_NETWORK_DEFAULT_COLOR_MAP[setting.platform] }}</span>
          </span>
        </div>
      </AppCard>
    </div>
  </div>
</template>
