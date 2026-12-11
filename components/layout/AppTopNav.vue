<script setup lang="ts">
import { ChevronDown, Flame, LogOut, Moon, Plus, Settings, Sun } from 'lucide-vue-next';
import { NAV_ITEMS, isNavItemActive } from '~/utils/navigation';

const route = useRoute();
const { user, logout } = useAuth();
const { isDark, toggleTheme } = useTheme();
const teamUsers = useTeamUsers();
const toast = useToast();

const isLoggingOut = ref<boolean>(false);
const isCreateModalOpen = ref<boolean>(false);
const isMobileUserMenuOpen = ref<boolean>(false);
const mobileUserMenuRef = ref<HTMLElement | null>(null);
const mobileMenuButtonRef = ref<HTMLButtonElement | null>(null);
const mobileLogoutItemRef = ref<HTMLButtonElement | null>(null);

const modalUsers = computed(() => teamUsers.users.value);

const themeAriaLabel = computed<string>(() =>
  isDark.value ? 'Passer en mode clair' : 'Passer en mode sombre',
);
const isSettingsActive = computed<boolean>(() => isNavItemActive(route.path, '/settings'));
const userInitial = computed<string>(() => {
  const name = user.value?.name.trim() ?? '';
  return name ? name.charAt(0).toUpperCase() : '?';
});

function closeMobileUserMenu(): void {
  isMobileUserMenuOpen.value = false;
}

function toggleMobileUserMenu(): void {
  isMobileUserMenuOpen.value = !isMobileUserMenuOpen.value;
  if (isMobileUserMenuOpen.value) {
    void nextTick(() => {
      mobileLogoutItemRef.value?.focus();
    });
  }
}

function handleDocumentClick(event: MouseEvent): void {
  if (!isMobileUserMenuOpen.value || !mobileUserMenuRef.value) {
    return;
  }
  const target = event.target;
  if (target instanceof Node && !mobileUserMenuRef.value.contains(target)) {
    closeMobileUserMenu();
  }
}

function handleDocumentKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && isMobileUserMenuOpen.value) {
    closeMobileUserMenu();
    void nextTick(() => {
      mobileMenuButtonRef.value?.focus();
    });
  }
}

function handleMenuFocusOut(event: FocusEvent): void {
  if (!isMobileUserMenuOpen.value || !mobileUserMenuRef.value) {
    return;
  }
  const nextTarget = event.relatedTarget;
  if (nextTarget instanceof Node && mobileUserMenuRef.value.contains(nextTarget)) {
    return;
  }
  if (nextTarget !== null) {
    closeMobileUserMenu();
  }
}

watch(
  () => route.fullPath,
  () => {
    closeMobileUserMenu();
  },
);

onMounted(() => {
  if (!import.meta.client) {
    return;
  }
  document.addEventListener('click', handleDocumentClick);
  document.addEventListener('keydown', handleDocumentKeydown);
});

onUnmounted(() => {
  if (!import.meta.client) {
    return;
  }
  document.removeEventListener('click', handleDocumentClick);
  document.removeEventListener('keydown', handleDocumentKeydown);
});

async function openCreateContentModal(): Promise<void> {
  closeMobileUserMenu();
  isCreateModalOpen.value = true;
  if (!teamUsers.initialized.value) {
    try {
      await teamUsers.fetchUsers();
    } catch (error: unknown) {
      console.warn('Impossible de charger les membres du duo :', error);
    }
  }
}

async function handleContentCreated(): Promise<void> {
  await refreshNuxtData();
}

async function handleLogout(): Promise<void> {
  if (isLoggingOut.value) {
    return;
  }

  closeMobileUserMenu();
  isLoggingOut.value = true;
  try {
    toast.info('Session fermée. À bientôt sur la piste !');
    await logout();
  } finally {
    isLoggingOut.value = false;
  }
}
</script>

<template>
  <header
    class="sticky top-0 z-30 h-[56px] sm:h-[60px] bg-surface/95 backdrop-blur-md border-b border-border"
  >
    <div
      class="max-w-7xl mx-auto h-full px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4"
    >
      <NuxtLink
        to="/"
        aria-label="Accueil The Social Manager"
        class="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span
          class="flex items-center justify-center w-8 h-8 rounded-lg bg-primary text-white shrink-0"
        >
          <Flame class="w-4 h-4" aria-hidden="true" />
        </span>
        <span class="inline-block font-display text-[13px] sm:text-sm font-bold tracking-tight text-text-primary truncate">
          Track Lab
        </span>
      </NuxtLink>

      <nav
        aria-label="Navigation principale"
        class="hidden md:flex items-center gap-0.5 xl:gap-1 min-w-0 overflow-x-auto no-scrollbar"
      >
        <NuxtLink
          v-for="item in NAV_ITEMS"
          :key="item.id"
          :to="item.to"
          :aria-current="isNavItemActive(route.path, item.to) ? 'page' : undefined"
          :class="[
            'inline-flex items-center gap-1.5 px-2 xl:px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
            isNavItemActive(route.path, item.to)
              ? 'bg-primary text-white'
              : 'text-text-muted hover:text-text-primary hover:bg-surface-elevated',
          ]"
        >
          <NavIcon :name="item.icon" class-name="w-3.5 h-3.5 shrink-0" />
          <span>{{ item.shortLabel }}</span>
        </NuxtLink>
      </nav>

      <div class="flex items-center gap-1 sm:gap-2 shrink-0">
        <button
          type="button"
          aria-label="Nouveau contenu"
          class="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-2.5 sm:px-3 rounded-full bg-primary hover:bg-primary-hover text-white text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          @click="openCreateContentModal"
        >
          <Plus class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span class="hidden xl:inline">Nouveau contenu</span>
          <span class="xl:hidden">Nouveau</span>
        </button>

        <AppButton
          variant="ghost"
          size="sm"
          icon-only
          class="w-10 h-10 md:w-9 md:h-9"
          :aria-label="themeAriaLabel"
          @click="toggleTheme"
        >
          <Sun v-if="isDark" class="w-4 h-4 text-warning" aria-hidden="true" />
          <Moon v-else class="w-4 h-4 text-text-muted" aria-hidden="true" />
        </AppButton>

        <NuxtLink
          to="/settings"
          aria-label="Paramètres des réseaux sociaux"
          :aria-current="isSettingsActive ? 'page' : undefined"
          :class="[
            'inline-flex items-center justify-center w-10 h-10 md:w-9 md:h-9 rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
            isSettingsActive
              ? 'bg-primary text-white border-primary'
              : 'border-transparent text-text-muted hover:text-text-primary hover:bg-surface-elevated',
          ]"
        >
          <Settings class="w-4 h-4" aria-hidden="true" />
        </NuxtLink>

        <div
          v-if="user"
          ref="mobileUserMenuRef"
          class="relative md:hidden"
          @focusout="handleMenuFocusOut"
        >
          <button
            ref="mobileMenuButtonRef"
            type="button"
            aria-label="Menu utilisateur"
            aria-haspopup="menu"
            :aria-expanded="isMobileUserMenuOpen ? 'true' : 'false'"
            class="inline-flex items-center justify-center gap-1 min-h-[40px] min-w-[40px] px-2 rounded-full bg-surface-elevated border border-border text-text-primary transition-colors hover:border-text-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            @click="toggleMobileUserMenu"
          >
            <span
              class="inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold text-white shrink-0"
              :style="{ backgroundColor: user.avatarColor }"
              aria-hidden="true"
            >
              {{ userInitial }}
            </span>
            <ChevronDown class="w-3.5 h-3.5 text-text-muted shrink-0" aria-hidden="true" />
          </button>

          <div
            v-if="isMobileUserMenuOpen"
            role="menu"
            aria-label="Actions du compte"
            class="absolute right-0 top-full mt-2 w-56 rounded-xl border border-border bg-surface shadow-lg p-2 z-40 space-y-1.5"
          >
            <div class="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-surface-elevated/70 border border-border/70">
              <span
                class="w-2.5 h-2.5 rounded-full shrink-0"
                :style="{ backgroundColor: user.avatarColor }"
                aria-hidden="true"
              />
              <span class="text-xs font-medium text-text-primary truncate">
                Connecté : {{ user.name }}
              </span>
            </div>

            <button
              ref="mobileLogoutItemRef"
              type="button"
              role="menuitem"
              :disabled="isLoggingOut"
              class="w-full inline-flex items-center gap-2 min-h-[40px] px-2.5 py-2 rounded-lg text-xs font-medium text-error hover:bg-error/10 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              @click="handleLogout"
            >
              <LogOut class="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{{ isLoggingOut ? 'Déconnexion...' : 'Se déconnecter' }}</span>
            </button>
          </div>
        </div>

        <div
          v-if="user"
          :title="user.name"
          class="hidden md:inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-surface-elevated border border-border"
        >
          <span
            class="w-2.5 h-2.5 rounded-full shrink-0"
            :style="{ backgroundColor: user.avatarColor }"
            aria-hidden="true"
          />
          <span class="sr-only xl:not-sr-only xl:inline text-xs font-medium text-text-primary max-w-[90px] truncate">
            {{ user.name }}
          </span>
        </div>

        <AppButton
          variant="ghost"
          size="sm"
          icon-only
          class="hidden md:inline-flex"
          :loading="isLoggingOut"
          aria-label="Se déconnecter"
          @click="handleLogout"
        >
          <LogOut v-if="!isLoggingOut" class="w-4 h-4" aria-hidden="true" />
        </AppButton>
      </div>
    </div>

    <EditorialItemModal
      v-model="isCreateModalOpen"
      :item-id="null"
      default-status="IDEA"
      :users="modalUsers"
      @saved="handleContentCreated"
    />
  </header>
</template>
