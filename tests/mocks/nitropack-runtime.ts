import type { H3Event } from 'h3';
import type { NitroErrorHandler } from 'nitropack/types';

export interface TestRuntimeConfig {
  sessionCookieSecure: boolean;
  appVersion: string;
  public: {
    appName: string;
    supabaseUrl: string;
    supabasePublishableKey: string;
    showDemoHint: boolean;
    demoEmails: string[];
  };
}

export function useRuntimeConfig(_event?: H3Event): TestRuntimeConfig {
  const showDemoHint =
    process.env.NODE_ENV !== 'production' && process.env.NUXT_PUBLIC_SHOW_DEMO_HINT === 'true';

  return {
    sessionCookieSecure: process.env.SESSION_COOKIE_SECURE === 'true',
    appVersion: '0.1.0',
    public: {
      appName: 'The Social Manager',
      supabaseUrl: process.env.NUXT_PUBLIC_SUPABASE_URL || '',
      supabasePublishableKey: process.env.NUXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '',
      showDemoHint,
      demoEmails: showDemoHint
        ? [
            process.env.SEED_ALEX_EMAIL || 'alex@socialmanager.local',
            process.env.SEED_HUGO_EMAIL || 'hugo@socialmanager.local',
          ]
        : [],
    },
  };
}

export function defineNitroPlugin<T>(plugin: T): T {
  return plugin;
}

export function defineNitroErrorHandler(handler: NitroErrorHandler): NitroErrorHandler {
  return handler;
}
