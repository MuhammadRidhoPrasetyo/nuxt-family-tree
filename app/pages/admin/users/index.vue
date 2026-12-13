<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { createUserSchema } from '#shared/utils/create-user'

definePageMeta({
  layout: 'admin',
  middleware: 'admin'
})

useSeoMeta({ title: 'Pengguna' })

type User = {
  id: string
  name: string
  email: string
  emailVerified: boolean
  image: string | null
  role: 'USER' | 'ADMIN'
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETED'
  createdAt: string
}

const { data, pending, error, refresh } = await useLazyFetch<{ users: User[] }>('/api/admin/users', {
  credentials: 'include',
  default: () => ({ users: [] })
})

const toast = useToast()
const creatingUser = ref(false)
const createUserOpen = ref(false)
const emptyForm = () => ({ name: '', email: '', password: '' })
const form = ref(emptyForm())

watch(createUserOpen, (open) => {
  if (!open) form.value = emptyForm()
})

const createUser = async ({ data }: FormSubmitEvent<typeof form.value>) => {
  if (creatingUser.value) return
  creatingUser.value = true

  try {
    await $fetch('/api/admin/users', {
      method: 'POST',
      body: data,
      credentials: 'include'
    })
    createUserOpen.value = false
    toast.add({ title: 'Pengguna berhasil ditambahkan', color: 'success' })
    await refresh()
  } catch (error) {
    const response = error as { data?: { message?: string } } | null
    toast.add({
      title: 'Gagal menambahkan pengguna',
      description: response?.data?.message || 'Silakan coba lagi.',
      color: 'error'
    })
  } finally {
    creatingUser.value = false
  }
}

const searchQuery = ref('')
const selectedRole = ref<string>('ALL')
const searchTerm = computed(() => searchQuery.value.trim().toLowerCase())
const hasFilters = computed(() => !!searchTerm.value || selectedRole.value !== 'ALL')
const filterKey = computed(() => `${selectedRole.value}:${searchTerm.value}`)

const roleFilterItems = [
  { label: 'Semua peran', value: 'ALL' },
  { label: 'User', value: 'USER' },
  { label: 'Admin', value: 'ADMIN' }
]

const filteredUsers = computed(() => {
  return data.value.users.filter((user) => {
    const matchesRole = selectedRole.value === 'ALL' || user.role === selectedRole.value
    const matchesSearch = user.name.toLowerCase().includes(searchTerm.value) || user.email.toLowerCase().includes(searchTerm.value)
    return matchesRole && matchesSearch
  })
})

const roleBadgeColor = {
  USER: 'neutral',
  ADMIN: 'primary'
} as const

const statusBadgeColor = {
  ACTIVE: 'success',
  SUSPENDED: 'warning',
  DELETED: 'error'
} as const

const statusLabel = {
  ACTIVE: 'Aktif',
  SUSPENDED: 'Ditangguhkan',
  DELETED: 'Dihapus'
}

const formatDate = (dateStr: string) => {
  return new Date(dateStr).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-3xl font-semibold tracking-tight text-highlighted">Pengguna</h1>
        <p class="mt-1 text-sm text-muted">Lihat peran, status akun, dan verifikasi email setiap pengguna.</p>
      </div>

      <UModal
        v-model:open="createUserOpen"
        title="Tambah Pengguna"
        description="Akun baru mendapat peran User."
        :dismissible="!creatingUser"
        :close="!creatingUser"
      >
        <UButton icon="i-lucide-user-plus" size="lg">Tambah Pengguna</UButton>

        <template #body>
          <UForm :schema="createUserSchema" :state="form" class="space-y-4" @submit="createUser">
            <UFormField label="Nama" name="name" required>
              <UInput v-model="form.name" autocomplete="name" class="w-full" />
            </UFormField>

            <UFormField label="Email" name="email" required>
              <UInput v-model="form.email" type="email" autocomplete="email" class="w-full" />
            </UFormField>

            <UFormField label="Kata Sandi" name="password" required>
              <UInput v-model="form.password" type="password" autocomplete="new-password" class="w-full" />
            </UFormField>

            <div class="flex justify-end gap-2">
              <UButton type="button" color="neutral" variant="outline" :disabled="creatingUser" @click="createUserOpen = false">
                Batal
              </UButton>
              <UButton type="submit" :loading="creatingUser">Buat Akun</UButton>
            </div>
          </UForm>
        </template>
      </UModal>
    </header>

    <div class="flex flex-col gap-2 sm:flex-row">
      <UInput v-model="searchQuery" aria-label="Cari pengguna" placeholder="Cari nama atau email" icon="i-lucide-search" size="lg" class="sm:w-80" />
      <USelect v-model="selectedRole" :items="roleFilterItems" aria-label="Filter peran" size="lg" class="sm:w-44" />
    </div>

    <PaginatedCards
      :items="filteredUsers"
      label="pengguna"
      :pending="pending"
      :error="!!error"
      :reset-key="filterKey"
      grid-class="sm:grid-cols-2 2xl:grid-cols-3"
      empty-icon="i-lucide-users"
      :empty-title="hasFilters ? 'Tidak ada pengguna yang cocok' : 'Belum ada pengguna'"
      :empty-description="hasFilters ? 'Ubah kata kunci atau filter peran untuk mencari lagi.' : 'Gunakan Tambah Pengguna untuk membuat akun.'"
      @retry="refresh()"
    >
      <template #item="{ item: user }">
        <UCard as="article" class="h-full" :ui="{ body: 'space-y-4 sm:p-5' }">
          <div class="flex items-start gap-3">
            <UAvatar :src="user.image ?? undefined" :alt="user.name" size="lg" aria-hidden="true" />
            <div class="min-w-0">
              <h2 class="font-semibold leading-tight wrap-anywhere text-highlighted">{{ user.name }}</h2>
              <p class="mt-1 text-sm wrap-anywhere text-muted">{{ user.email }}</p>
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            <UBadge :color="roleBadgeColor[user.role]" variant="subtle">{{ user.role }}</UBadge>
            <UBadge :color="statusBadgeColor[user.status]" variant="subtle">{{ statusLabel[user.status] }}</UBadge>
          </div>
          <dl class="space-y-1 border-t border-default pt-3 text-sm">
            <div class="flex flex-wrap gap-x-2">
              <dt class="text-muted">Email</dt>
              <dd>{{ user.emailVerified ? 'Terverifikasi' : 'Belum diverifikasi' }}</dd>
            </div>
            <div class="flex flex-wrap gap-x-2">
              <dt class="text-muted">Bergabung</dt>
              <dd><time :datetime="user.createdAt">{{ formatDate(user.createdAt) }}</time></dd>
            </div>
          </dl>
        </UCard>
      </template>
    </PaginatedCards>
  </div>
</template>
