<template>
  <div class="min-h-screen flex flex-col bg-bg text-text-primary">
    <AppTopNav />

    <main
      class="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:pb-8"
    >
      <slot />
    </main>

    <AppMobileNav />
  </div>
</template>
