<script setup lang="ts">
definePageMeta({
  layout: 'auth'
})

useSeoMeta({ title: 'Beta Internal' })
</script>

<template>
  <UCard class="w-full max-w-md">
    <template #header>
      <h1 class="text-2xl font-semibold text-highlighted">Beta Internal</h1>
    </template>

    <p class="text-sm text-muted">
      Family Tree sedang dalam tahap beta untuk penggunaan internal. Pendaftaran publik belum dibuka.
      Hubungi admin jika Anda memerlukan akses.
    </p>

    <template #footer>
      <UButton to="/login" block>Masuk dengan Akun yang Ada</UButton>
    </template>
  </UCard>
</template>
