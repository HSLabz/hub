<script setup lang="ts">
import { AlertCircle, ArrowRight, Eye, EyeOff, Flame, Lock, Mail, Sparkles } from 'lucide-vue-next';
import { loginInputSchema } from '#shared/types/auth';
import { normalizeApiError } from '~/utils/api-error';

definePageMeta({
  layout: 'auth',
});

useSeoMeta({
  title: 'Connexion',
  description: 'Accès privé au cockpit The Social Manager pour le duo Track & Studio.',
});

const route = useRoute();
const config = useRuntimeConfig();
const { login } = useAuth();
const toast = useToast();

const emailId = 'login-email';
const passwordId = 'login-password';
const emailErrorId = 'login-email-error';
const passwordErrorId = 'login-password-error';

const form = reactive({
  email: '',
  password: '',
});

const fieldErrors = reactive<{
  email?: string;
  password?: string;
}>({});

const formError = ref<string | null>(null);
const isSubmitting = ref<boolean>(false);
const showPassword = ref<boolean>(false);

const showDemoHint = computed<boolean>(
  () =>
    Boolean(import.meta.dev) &&
    config.public.showDemoHint === true &&
    Array.isArray(config.public.demoEmails) &&
    config.public.demoEmails.length > 0,
);

function clearFieldError(field: 'email' | 'password'): void {
  fieldErrors[field] = undefined;
  if (formError.value) {
    formError.value = null;
  }
}

function selectDemoEmail(email: string): void {
  form.email = email;
  clearFieldError('email');
}

function resolveRedirectTarget(): string {
  const rawRedirect = route.query.redirect;
  if (
    typeof rawRedirect === 'string' &&
    rawRedirect.startsWith('/') &&
    !rawRedirect.startsWith('//') &&
    !rawRedirect.startsWith('/\\') &&
    !/^\/login(?:$|[/?#])/.test(rawRedirect)
  ) {
    return rawRedirect;
  }
  return '/';
}

async function handleSubmit(): Promise<void> {
  if (isSubmitting.value) {
    return;
  }

  fieldErrors.email = undefined;
  fieldErrors.password = undefined;
  formError.value = null;

  const parsed = loginInputSchema.safeParse({
    email: form.email,
    password: form.password,
  });

  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors;
    if (flattened.email?.[0]) {
      fieldErrors.email = flattened.email[0];
    }
    if (flattened.password?.[0]) {
      fieldErrors.password = flattened.password[0];
    }
    return;
  }

  isSubmitting.value = true;
  try {
    const authenticatedUser = await login(parsed.data);
    toast.success(`Bienvenue sur la piste, ${authenticatedUser.name} !`, 'Session ouverte');
    await navigateTo(resolveRedirectTarget());
  } catch (error: unknown) {
    const normalized = normalizeApiError(error);

    if (normalized.code === 'VALIDATION_ERROR') {
      if (normalized.fieldErrors.email) {
        fieldErrors.email = normalized.fieldErrors.email;
      }
      if (normalized.fieldErrors.password) {
        fieldErrors.password = normalized.fieldErrors.password;
      }
      if (!normalized.fieldErrors.email && !normalized.fieldErrors.password) {
        formError.value = normalized.message;
      }
      return;
    }

    if (normalized.statusCode === 401 || normalized.code === 'UNAUTHORIZED') {
      formError.value = 'Identifiants invalides. Vérifiez votre email et votre mot de passe.';
      return;
    }

    formError.value = normalized.message;
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="text-center space-y-3">
      <div
        class="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/15 border border-primary/35 text-primary mx-auto"
      >
        <Flame class="w-7 h-7" aria-hidden="true" />
      </div>
      <div>
        <p class="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Track &amp; Studio
        </p>
        <h1 class="mt-1 font-display text-2xl sm:text-3xl font-bold text-text-primary">
          The Social Manager
        </h1>
        <p class="mt-1.5 text-sm text-text-muted">
          Cockpit privé du duo — connectez-vous pour piloter vos tournages et sorties.
        </p>
      </div>
    </div>

    <AppCard padding="lg">
      <form class="space-y-5" novalidate @submit.prevent="handleSubmit">
        <div
          v-if="formError"
          role="alert"
          class="flex items-start gap-2.5 p-3.5 rounded-lg border border-error/40 bg-error/10 text-sm text-error"
        >
          <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{{ formError }}</span>
        </div>

        <div class="space-y-1.5">
          <label :for="emailId" class="block text-sm font-medium text-text-primary">
            Adresse email
          </label>
          <div class="relative">
            <Mail
              class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted"
              aria-hidden="true"
            />
            <input
              :id="emailId"
              v-model="form.email"
              type="email"
              name="email"
              autocomplete="email"
              inputmode="email"
              placeholder="alex@socialmanager.local"
              :aria-invalid="fieldErrors.email ? 'true' : undefined"
              :aria-describedby="fieldErrors.email ? emailErrorId : undefined"
              :disabled="isSubmitting"
              :class="[
                'w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 transition-colors focus:outline-none focus:ring-2 focus:ring-primary',
                fieldErrors.email ? 'border-error focus:ring-error' : 'border-border',
              ]"
              @input="clearFieldError('email')"
            />
          </div>
          <p v-if="fieldErrors.email" :id="emailErrorId" role="alert" class="text-xs text-error">
            {{ fieldErrors.email }}
          </p>
        </div>

        <div class="space-y-1.5">
          <label :for="passwordId" class="block text-sm font-medium text-text-primary">
            Mot de passe
          </label>
          <div class="relative">
            <Lock
              class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted"
              aria-hidden="true"
            />
            <input
              :id="passwordId"
              v-model="form.password"
              :type="showPassword ? 'text' : 'password'"
              name="password"
              autocomplete="current-password"
              placeholder="••••••••••••"
              :aria-invalid="fieldErrors.password ? 'true' : undefined"
              :aria-describedby="fieldErrors.password ? passwordErrorId : undefined"
              :disabled="isSubmitting"
              :class="[
                'w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-lg border bg-surface-elevated text-base sm:text-sm text-text-primary placeholder:text-text-muted/70 transition-colors focus:outline-none focus:ring-2 focus:ring-primary',
                fieldErrors.password ? 'border-error focus:ring-error' : 'border-border',
              ]"
              @input="clearFieldError('password')"
            />
            <button
              type="button"
              :aria-label="showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
              :disabled="isSubmitting"
              class="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-11 h-11 rounded-md text-text-muted hover:text-text-primary hover:bg-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              @click="showPassword = !showPassword"
            >
              <EyeOff v-if="showPassword" class="w-4 h-4" aria-hidden="true" />
              <Eye v-else class="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <p
            v-if="fieldErrors.password"
            :id="passwordErrorId"
            role="alert"
            class="text-xs text-error"
          >
            {{ fieldErrors.password }}
          </p>
        </div>

        <AppButton type="submit" variant="primary" size="lg" block :loading="isSubmitting">
          <span>{{ isSubmitting ? 'Connexion en cours...' : 'Entrer dans le cockpit' }}</span>
          <template #icon-right>
            <ArrowRight v-if="!isSubmitting" class="w-4 h-4" aria-hidden="true" />
          </template>
        </AppButton>
      </form>
    </AppCard>

    <div
      v-if="showDemoHint"
      class="rounded-xl border border-border bg-surface-elevated p-4 space-y-2.5"
    >
      <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary">
        <Sparkles class="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Mode développement — Comptes du duo</span>
      </div>
      <p class="text-xs text-text-muted">
        Sélectionnez un email pré-provisionné pour pré-remplir le champ identifiant :
      </p>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="demoEmail in config.public.demoEmails"
          :key="demoEmail"
          type="button"
          class="min-h-[40px] px-3 py-1.5 rounded-full text-xs font-mono bg-surface border border-border text-text-primary hover:border-primary hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          @click="selectDemoEmail(demoEmail)"
        >
          {{ demoEmail }}
        </button>
      </div>
    </div>
  </div>
</template>
