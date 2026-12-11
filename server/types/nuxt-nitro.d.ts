import type { NitroConfig } from 'nitropack/types';

declare module '@nuxt/schema' {
  interface NitroTypes {
    config: NitroConfig;
  }
}

export {};
