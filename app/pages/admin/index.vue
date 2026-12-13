<script setup lang="ts">
definePageMeta({
  layout: 'admin',
  middleware: 'admin'
})

useSeoMeta({ title: 'Dashboard Admin' })

const { data, pending, error, refresh } = await useLazyFetch<{
  stats: {
    usersCount: number
    familiesCount: number
    membersCount: number
    mediaCount: number
  }
  recentUsers: Array<{
    id: string
    name: string
    email: string
    image: string | null
    createdAt: string
  }>
  recentFamilies: Array<{
    id: string
    name: string
    slug: string
    createdAt: string
    ownerName: string | null
    ownerEmail: string | null
  }>
}>('/api/admin/stats', {
  credentials: 'include'
})

const statsItems = computed(() => {
  if (!data.value) return []
  return [
    { label: 'Total Pengguna', value: data.value.stats.usersCount, icon: 'i-lucide-users' },
    { label: 'Total Silsilah', value: data.value.stats.familiesCount, icon: 'i-lucide-git-fork' },
    { label: 'Total Anggota', value: data.value.stats.membersCount, icon: 'i-lucide-user-check' },
    { label: 'Total Media', value: data.value.stats.mediaCount, icon: 'i-lucide-image' }
  ]
})

const formatDate = (dateStr: string) => {
  return new Date(dateStr).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  })
}
</script>

<template>
  <div class="space-y-6">
    <header>
      <h1 class="text-3xl font-semibold tracking-tight text-highlighted">Ringkasan Admin</h1>
      <p class="mt-1 text-sm text-muted">Pantau jumlah akun dan silsilah yang tersimpan di Family Tree.</p>
    </header>

    <div v-if="pending" class="grid grid-cols-2 gap-3 xl:grid-cols-4" role="status">
      <span class="sr-only">Memuat ringkasan admin</span>
      <USkeleton v-for="i in 4" :key="i" class="h-24 w-full" />
    </div>
    <UAlert
      v-else-if="error"
      role="alert"
      color="error"
      variant="subtle"
      title="Gagal memuat ringkasan admin"
      :actions="[{ label: 'Coba lagi', color: 'neutral', variant: 'outline', onClick: () => refresh() }]"
    />
    <dl v-else-if="data" class="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-default bg-border xl:grid-cols-4">
      <div v-for="stat in statsItems" :key="stat.label" class="bg-default p-3 sm:p-4">
        <dt class="flex flex-wrap items-center gap-2 text-sm text-muted">
          <UIcon :name="stat.icon" class="size-4 shrink-0" />
          {{ stat.label }}
        </dt>
        <dd class="mt-2 text-2xl font-semibold tabular-nums text-highlighted">{{ stat.value }}</dd>
      </div>
    </dl>

    <div v-if="!error" class="grid gap-8 xl:grid-cols-2">
      <section aria-labelledby="recent-users-heading">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="recent-users-heading" class="text-lg font-semibold text-highlighted">Pendaftaran Terbaru</h2>
          <UButton to="/admin/users" color="neutral" variant="ghost" class="min-h-11">Semua pengguna</UButton>
        </div>
        <PaginatedCards
          :items="data?.recentUsers ?? []"
          label="pendaftaran terbaru"
          :page-size="3"
          grid-class="grid-cols-1"
          :pending="pending"
          empty-icon="i-lucide-users"
          empty-title="Belum ada pendaftaran"
          empty-description="Akun yang baru dibuat akan tampil di sini."
        >
          <template #item="{ item: user }">
            <UCard as="article" :ui="{ body: 'flex flex-wrap items-center justify-between gap-3 sm:px-4 sm:py-3' }">
              <div class="flex min-w-0 items-center gap-3">
                <UAvatar :src="user.image ?? undefined" :alt="user.name" aria-hidden="true" />
                <div class="min-w-0">
                  <h3 class="font-medium wrap-anywhere text-highlighted">{{ user.name }}</h3>
                  <p class="text-sm wrap-anywhere text-muted">{{ user.email }}</p>
                </div>
              </div>
              <time :datetime="user.createdAt" class="text-sm text-muted">{{ formatDate(user.createdAt) }}</time>
            </UCard>
          </template>
        </PaginatedCards>
      </section>

      <section aria-labelledby="recent-families-heading">
        <div class="mb-3 flex min-h-11 items-center">
          <h2 id="recent-families-heading" class="text-lg font-semibold text-highlighted">Silsilah Terbaru</h2>
        </div>
        <PaginatedCards
          :items="data?.recentFamilies ?? []"
          label="silsilah terbaru"
          :page-size="3"
          grid-class="grid-cols-1"
          :pending="pending"
          empty-icon="i-lucide-git-fork"
          empty-title="Belum ada silsilah"
          empty-description="Pohon keluarga yang baru dibuat akan tampil di sini."
        >
          <template #item="{ item: family }">
            <UCard as="article" :ui="{ body: 'flex flex-wrap items-start justify-between gap-3 sm:px-4 sm:py-3' }">
              <div class="min-w-0">
                <h3 class="font-medium wrap-anywhere text-highlighted">{{ family.name }}</h3>
                <p class="text-sm wrap-anywhere text-muted">/{{ family.slug }}</p>
                <p v-if="family.ownerName || family.ownerEmail" class="mt-1 text-sm wrap-anywhere text-muted">
                  Pemilik {{ family.ownerName || family.ownerEmail }}
                </p>
              </div>
              <time :datetime="family.createdAt" class="text-sm text-muted">{{ formatDate(family.createdAt) }}</time>
            </UCard>
          </template>
        </PaginatedCards>
      </section>
    </div>
  </div>
</template>
