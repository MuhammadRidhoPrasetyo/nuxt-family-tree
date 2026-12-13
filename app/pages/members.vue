<script setup lang="ts">
definePageMeta({
  layout: 'dashboard',
  middleware: 'auth'
})

useSeoMeta({ title: 'Anggota Keluarga' })

const { data, pending, error, refresh } = await useLazyFetch('/api/members')
const members = computed(() => data.value?.members ?? [])

const dateFormatter = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' })

const genderLabel: Record<string, string> = {
  MALE: 'Laki-laki',
  FEMALE: 'Perempuan',
  UNKNOWN: 'Tidak diketahui'
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-semibold text-highlighted">
          Anggota Keluarga
        </h1>
        <p class="text-sm text-muted">
          Daftar seluruh anggota keluarga yang terdaftar dalam workspace Anda.
        </p>
      </div>

      <UButton to="/families" icon="i-lucide-git-fork">
        Daftar Keluarga
      </UButton>
    </div>

    <UCard>
      <div v-if="pending" class="space-y-3" aria-label="Memuat anggota keluarga" aria-busy="true">
        <USkeleton v-for="item in 3" :key="item" class="h-16 w-full" />
      </div>

      <div v-else-if="error" class="flex min-h-64 flex-col items-center justify-center gap-3 text-center" role="alert">
        <p class="text-sm text-muted">Daftar anggota gagal dimuat.</p>
        <UButton color="neutral" variant="outline" @click="refresh()">Coba Lagi</UButton>
      </div>

      <div v-else-if="!members.length" class="flex min-h-64 flex-col items-center justify-center text-center">
        <UIcon name="i-lucide-users" class="mb-3 size-10 text-muted" />
        <h2 class="text-lg font-semibold text-highlighted">Belum ada anggota</h2>
        <p class="mt-1 max-w-md text-sm text-muted">Buka daftar keluarga untuk melihat pohon silsilah dan menambahkan anggota.</p>
      </div>

      <div v-else class="divide-y divide-default">
        <div
          v-for="member in members"
          :key="member.id"
          class="flex flex-col gap-4 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="font-semibold text-highlighted">{{ member.fullName }}<template v-if="member.nickname"> ({{ member.nickname }})</template></h2>
              <UBadge variant="subtle" color="primary">{{ member.familyName }}</UBadge>
            </div>
            <div class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
              <span>{{ genderLabel[member.gender] }}</span>
              <span v-if="member.birthPlace || member.birthDate">
                Lahir {{ [member.birthPlace, member.birthDate && dateFormatter.format(new Date(member.birthDate))].filter(Boolean).join(', ') }}
              </span>
              <span v-if="member.occupation">{{ member.occupation }}</span>
            </div>
          </div>

          <div class="shrink-0">
            <UButton :to="`/families/${member.familyId}`" icon="i-lucide-git-fork" color="neutral" variant="outline" size="sm">
              Buka Pohon
            </UButton>
          </div>
        </div>
      </div>
    </UCard>
  </div>
</template>
