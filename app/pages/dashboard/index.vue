<script setup lang="ts">
import { NuxtLink } from '#components'

definePageMeta({
  layout: 'dashboard',
  middleware: 'auth'
})

useSeoMeta({ title: 'Dashboard' })

const currentUser = useCurrentUser()
const authClient = useAuthClient()
const toast = useToast()
const sendingVerification = ref(false)

const { data: statsData, pending, error, refresh } = await useLazyFetch<{
  familiesCount: number
  membersCount: number
  invitationsCount: number
  mediaCount: number
}>('/api/dashboard/stats', {
  credentials: 'include'
})

const stats = computed(() => [
  {
    label: 'Pohon keluarga',
    value: statsData.value?.familiesCount,
    icon: 'i-lucide-git-fork',
    detail: 'Buka daftar keluarga',
    to: '/families'
  },
  {
    label: 'Anggota keluarga',
    value: statsData.value?.membersCount,
    icon: 'i-lucide-users',
    detail: 'Lihat daftar anggota',
    to: '/members'
  },
  {
    label: 'Undangan masuk',
    value: statsData.value?.invitationsCount,
    icon: 'i-lucide-mail',
    detail: 'Tinjau undangan',
    to: '/invitations'
  },
  {
    label: 'Media keluarga',
    value: statsData.value?.mediaCount,
    icon: 'i-lucide-images',
    detail: 'File dari pohon yang dapat Anda akses'
  }
])

const numberFormatter = new Intl.NumberFormat('id-ID')

const sendVerification = async () => {
  if (!currentUser.value?.email) {
    return
  }

  sendingVerification.value = true
  const { error } = await authClient.sendVerificationEmail({
    email: currentUser.value.email,
    callbackURL: '/dashboard'
  })
  sendingVerification.value = false

  if (error) {
    toast.add({ title: 'Gagal mengirim verifikasi', description: error.message, color: 'error' })
    return
  }

  toast.add({ title: 'Permintaan verifikasi diterima', description: 'Periksa kotak masuk atau log server pada mode pengembangan.' })
}
</script>

<template>
  <div class="space-y-8">
    <header class="flex flex-col items-start gap-5 rounded-xl border border-primary/15 bg-primary-50/75 px-5 py-6 sm:px-7 lg:flex-row lg:items-end lg:justify-between lg:py-9 dark:bg-primary-950/40">
      <div class="min-w-0">
        <h1 class="text-2xl font-semibold tracking-tight wrap-anywhere text-highlighted sm:text-3xl">
          {{ currentUser?.name ? `Selamat datang, ${currentUser.name}` : 'Dashboard Keluarga' }}
        </h1>
        <p class="mt-2 text-sm text-muted">Catat silsilah keluarga dan kelola akses bersama kerabat.</p>
      </div>
      <UButton to="/families/create" icon="i-lucide-plus" size="lg" class="min-h-11 shrink-0">
        Buat Pohon Keluarga
      </UButton>
    </header>
    <UAlert
      v-if="currentUser && !currentUser.emailVerified"
      icon="i-lucide-mail-warning"
      color="warning"
      variant="subtle"
      title="Email belum diverifikasi"
      description="Akun yang dibuat dengan register biasa perlu verifikasi email sebelum fitur kolaborasi dan undangan dibuka penuh."
      :actions="[{ label: 'Kirim verifikasi', loading: sendingVerification, onClick: sendVerification }]"
    />

    <section aria-labelledby="workspace-stats-heading">
      <h2 id="workspace-stats-heading" class="mb-4 text-lg font-semibold text-highlighted">Ringkasan Keluarga</h2>
      <p v-if="pending" role="status" class="sr-only">Memuat ringkasan keluarga</p>
      <UAlert
        v-if="error"
        role="alert"
        color="error"
        variant="subtle"
        title="Gagal memuat ringkasan keluarga"
        :actions="[{ label: 'Coba lagi', color: 'neutral', variant: 'outline', onClick: () => refresh() }]"
        class="mb-4"
      />

      <ul role="list" class="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <li v-for="stat in stats" :key="stat.label" class="min-w-0">
          <component
            :is="stat.to ? NuxtLink : 'div'"
            :to="stat.to"
            class="group flex h-full min-w-0 flex-col rounded-xl border border-default bg-default"
            :class="stat.to && 'transition-colors hover:border-accented hover:bg-elevated/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'"
          >
            <dl class="flex flex-1 items-start justify-between gap-3 p-4 sm:p-5">
              <div class="min-w-0">
                <dt class="text-sm font-medium wrap-anywhere text-toned">{{ stat.label }}</dt>
                <dd class="mt-2 flex min-h-10 items-center text-3xl font-semibold tracking-tight wrap-anywhere tabular-nums text-highlighted">
                  <USkeleton v-if="pending" class="h-8 w-12 rounded-md" aria-hidden="true" />
                  <span v-else-if="stat.value !== undefined">{{ numberFormatter.format(stat.value) }}</span>
                  <span v-else class="text-muted" aria-label="Jumlah belum tersedia">–</span>
                </dd>
              </div>
              <span class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-elevated text-toned" aria-hidden="true">
                <UIcon :name="stat.icon" class="size-5" />
              </span>
            </dl>
            <p class="flex min-h-12 items-center justify-between gap-2 border-t border-default px-4 py-2.5 text-sm text-muted sm:px-5">
              <span :class="stat.to && 'font-medium group-hover:text-highlighted'">{{ stat.detail }}</span>
              <UIcon v-if="stat.to" name="i-lucide-chevron-right" class="size-4 shrink-0" aria-hidden="true" />
            </p>
          </component>
        </li>
      </ul>
    </section>
  </div>
</template>
