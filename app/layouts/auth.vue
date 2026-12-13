<template>
  <div class="flex min-h-dvh flex-col bg-muted">
    <main class="grid flex-1 place-items-center px-4 py-10">
      <slot />
    </main>
    <footer class="px-4 py-4 text-center text-sm text-muted">
      <AppCopyright />
    </footer>
  </div>
</template>

