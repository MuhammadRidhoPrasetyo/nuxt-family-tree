<script setup lang="ts">
useHead({
  titleTemplate: title => title ? `${title} | Family Tree` : 'Family Tree'
})
</script>

<template>
  <UApp>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
