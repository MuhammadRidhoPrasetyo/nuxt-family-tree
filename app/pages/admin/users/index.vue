<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { createUserSchema, updateUserSchema } from '#shared/utils/create-user'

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
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN'
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETED'
  createdAt: string
}

const { data, pending, error, refresh } = await useLazyFetch<{ users: User[] }>('/api/admin/users', {
  credentials: 'include',
  default: () => ({ users: [] })
})

const toast = useToast()
const currentUser = useCurrentUser()
const savingUser = ref(false)
const deletingId = ref<string | null>(null)
const userFormOpen = ref(false)
const editingUser = ref<User | null>(null)
const form = ref({ name: '', email: '', password: '' })
let formTrigger: HTMLElement | null = null

watch(userFormOpen, (open) => {
  if (!open) form.value.password = ''
})

const modalContent = {
  onCloseAutoFocus(event: Event) {
    if (formTrigger?.isConnected) {
      event.preventDefault()
      formTrigger.focus()
    }
    formTrigger = null
  }
}

const openUserForm = (event: MouseEvent, user: User | null = null) => {
  formTrigger = event.currentTarget as HTMLElement
  editingUser.value = user
  form.value = { name: user?.name ?? '', email: user?.email ?? '', password: '' }
  userFormOpen.value = true
}

const showUserError = (error: unknown, title: string) => {
  const response = error as { data?: { message?: string } } | null
  toast.add({ title, description: response?.data?.message || 'Silakan coba lagi.', color: 'error' })
}

const saveUser = async ({ data }: FormSubmitEvent<{ name: string; email: string; password?: string }>) => {
  if (savingUser.value) return
  const user = editingUser.value
  savingUser.value = true

  try {
    if (user) {
      const { user: updatedUser } = await $fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
        method: 'PATCH',
        body: { name: data.name, email: data.email },
        credentials: 'include'
      })
      if (currentUser.value?.id === updatedUser.id) {
        currentUser.value = { ...currentUser.value, ...updatedUser }
      }
    } else {
      await $fetch('/api/admin/users', { method: 'POST', body: data, credentials: 'include' })
    }
    userFormOpen.value = false
    toast.add({ title: user ? 'Pengguna berhasil diperbarui' : 'Pengguna berhasil ditambahkan', color: 'success' })
    await refresh()
  } catch (error) {
    showUserError(error, user ? 'Gagal memperbarui pengguna' : 'Gagal menambahkan pengguna')
  } finally {
    savingUser.value = false
  }
}

const canManageUser = (user: User) => user.status !== 'DELETED'
  && (user.role !== 'SUPER_ADMIN' || currentUser.value?.role === 'SUPER_ADMIN')

const removeUser = async (user: User) => {
  if (deletingId.value || !confirm(`Hapus akun ${user.name} (${user.email})? Pengguna ini tidak akan bisa masuk lagi.`)) return
  deletingId.value = user.id

  try {
    await $fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, { method: 'DELETE', credentials: 'include' })
    toast.add({ title: 'Pengguna berhasil dihapus', color: 'success' })
    await refresh()
  } catch (error) {
    showUserError(error, 'Gagal menghapus pengguna')
  } finally {
    deletingId.value = null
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
  { label: 'Admin', value: 'ADMIN' },
  { label: 'Super Admin', value: 'SUPER_ADMIN' }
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
  ADMIN: 'primary',
  SUPER_ADMIN: 'primary'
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
        <p class="mt-1 text-sm text-muted">Kelola akun pengguna dan lihat status verifikasi email.</p>
      </div>

      <UButton icon="i-lucide-user-plus" size="lg" aria-haspopup="dialog" @click="openUserForm($event)">Tambah Pengguna</UButton>

      <UModal
        v-model:open="userFormOpen"
        :title="editingUser ? 'Edit Pengguna' : 'Tambah Pengguna'"
        :description="editingUser ? 'Alamat email baru perlu diverifikasi kembali.' : 'Akun baru mendapat peran User.'"
        :dismissible="!savingUser"
        :close="!savingUser"
        :content="modalContent"
      >
        <template #body>
          <UForm :schema="editingUser ? updateUserSchema : createUserSchema" :state="form" class="space-y-4" @submit="saveUser">
            <UFormField label="Nama" name="name" required>
              <UInput v-model="form.name" autocomplete="name" class="w-full" />
            </UFormField>

            <UFormField label="Email" name="email" required>
              <UInput v-model="form.email" type="email" autocomplete="email" class="w-full" />
            </UFormField>

            <UFormField v-if="!editingUser" label="Kata Sandi" name="password" required>
              <UInput v-model="form.password" type="password" autocomplete="new-password" class="w-full" />
            </UFormField>

            <div class="flex justify-end gap-2">
              <UButton type="button" color="neutral" variant="outline" :disabled="savingUser" @click="userFormOpen = false">
                Batal
              </UButton>
              <UButton type="submit" :loading="savingUser">{{ editingUser ? 'Simpan Perubahan' : 'Buat Akun' }}</UButton>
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
        <UCard as="article" class="flex h-full flex-col" :ui="{ body: 'flex-1 space-y-4 sm:p-5', footer: 'flex flex-wrap items-center gap-2 px-4 py-2 sm:px-5' }">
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

          <template v-if="canManageUser(user)" #footer>
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-lucide-pencil"
              aria-haspopup="dialog"
              :aria-label="`Edit pengguna ${user.name}`"
              :disabled="deletingId === user.id"
              class="min-h-11"
              @click="openUserForm($event, user)"
            >
              Edit
            </UButton>
            <UButton
              v-if="user.id !== currentUser?.id"
              color="error"
              variant="ghost"
              icon="i-lucide-trash-2"
              :aria-label="`Hapus pengguna ${user.name}`"
              :disabled="deletingId !== null"
              :loading="deletingId === user.id"
              class="min-h-11"
              @click="removeUser(user)"
            >
              Hapus
            </UButton>
          </template>
        </UCard>
      </template>
    </PaginatedCards>
  </div>
</template>
