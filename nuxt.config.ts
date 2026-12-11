export default defineNuxtConfig({
  compatibilityDate: '2025-02-01',
  devtools: { enabled: false },

  app: {
    head: {
      htmlAttrs: {
        lang: 'fr',
      },
      meta: [
        {
          name: 'viewport',
          content: 'width=device-width, initial-scale=1, viewport-fit=cover',
        },
      ],
    },
  },

  typescript: {
    strict: true,
    typeCheck: false,
  },

  modules: ['@nuxtjs/tailwindcss'],

  tailwindcss: {
    cssPath: '~/assets/css/main.css',
  },

  components: [
    {
      path: '~/components',
      pathPrefix: false,
    },
  ],

  nitro: {
    errorHandler: '~/server/error',
  },

  runtimeConfig: {
    sessionCookieSecure: process.env.SESSION_COOKIE_SECURE === 'true',
    appVersion: '0.1.0',
    public: {
      supabaseUrl: process.env.NUXT_PUBLIC_SUPABASE_URL || '',
      supabasePublishableKey: process.env.NUXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '',
      appName: 'The Social Manager',
      showDemoHint:
        process.env.NODE_ENV !== 'production' && process.env.NUXT_PUBLIC_SHOW_DEMO_HINT === 'true',
      demoEmails: [
        process.env.SEED_ALEX_EMAIL || 'alex@socialmanager.local',
        process.env.SEED_HUGO_EMAIL || 'hugo@socialmanager.local',
      ].filter(
        () =>
          process.env.NODE_ENV !== 'production' &&
          process.env.NUXT_PUBLIC_SHOW_DEMO_HINT === 'true',
      ),
    },
  },
});
