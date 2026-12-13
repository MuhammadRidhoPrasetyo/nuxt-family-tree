<script setup lang="ts">
definePageMeta({
  layout: 'admin',
  middleware: 'admin'
})

useSeoMeta({ title: 'Peran' })

type Role = {
  id: string
  name: string
  description: string | null
  createdAt: string
}

const toast = useToast()
const loading = ref(false)
const createOpen = ref(false)
const deletingId = ref<string | null>(null)

const form = reactive({
  name: '',
  description: ''
})

const { data, pending, error, refresh } = await useLazyFetch<{ roles: Role[] }>('/api/admin/roles', {
  credentials: 'include',
  default: () => ({ roles: [] })
})

const createRole = async () => {
  if (!form.name.trim()) return
  loading.value = true

  try {
    await $fetch('/api/admin/roles', {
      method: 'POST',
      body: form,
      credentials: 'include'
    })
    toast.add({ title: 'Role berhasil ditambahkan' })
    form.name = ''
    form.description = ''
    createOpen.value = false
    await refresh()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gagal menambahkan role.'
    toast.add({ title: 'Gagal', description: message, color: 'error' })
  } finally {
    loading.value = false
  }
}

const deleteRole = async (id: string, name: string) => {
  if (!confirm(`Hapus role "${name}"?`)) return
  deletingId.value = id

  try {
    await $fetch(`/api/admin/roles/${id}`, {
      method: 'DELETE',
      credentials: 'include'
    })
    toast.add({ title: 'Role berhasil dihapus' })
    await refresh()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gagal menghapus role.'
    toast.add({ title: 'Gagal', description: message, color: 'error' })
  } finally {
    deletingId.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-3xl font-semibold tracking-tight text-highlighted">Peran</h1>
        <p class="mt-1 text-sm text-muted">Tentukan peran yang dapat diberikan kepada akun pengguna.</p>
      </div>
      <UModal v-model:open="createOpen" title="Tambah Peran" :close="!loading" :dismissible="!loading">
        <UButton icon="i-lucide-plus" size="lg">Tambah Peran</UButton>
        <template #body>
          <form class="space-y-4" @submit.prevent="createRole">
            <UFormField label="Nama Peran" name="name" required>
              <UInput v-model="form.name" required class="w-full" />
            </UFormField>
            <UFormField label="Deskripsi" name="description">
              <UTextarea v-model="form.description" :rows="3" class="w-full" />
            </UFormField>
            <UButton type="submit" :loading="loading">Simpan Peran</UButton>
          </form>
        </template>
      </UModal>
    </header>

    <PaginatedCards
      :items="data.roles"
      label="peran"
      grid-class="sm:grid-cols-2 2xl:grid-cols-3"
      :pending="pending"
      :error="!!error"
      empty-icon="i-lucide-shield"
      empty-title="Belum ada peran"
      empty-description="Tambahkan peran untuk mengatur hak akses pengguna."
      @retry="refresh()"
    >
      <template #item="{ item: role }">
        <UCard as="article" class="h-full" :ui="{ body: 'sm:p-5' }">
          <div class="flex items-start gap-3">
            <UIcon name="i-lucide-shield" class="mt-1 size-5 shrink-0 text-muted" />
            <div class="min-w-0 flex-1">
              <h2 class="font-semibold wrap-anywhere text-highlighted">{{ role.name }}</h2>
              <p v-if="role.description" class="mt-1 text-sm wrap-anywhere text-muted">{{ role.description }}</p>
              <p v-if="role.name === 'USER' || role.name === 'ADMIN'" class="mt-1 text-sm text-muted">Peran bawaan</p>
            </div>
            <UButton
              v-if="role.name !== 'USER' && role.name !== 'ADMIN'"
              icon="i-lucide-trash-2"
              color="error"
              variant="ghost"
              :aria-label="`Hapus peran ${role.name}`"
              :disabled="deletingId !== null"
              :loading="deletingId === role.id"
              class="-me-2 -mt-2 min-h-11 min-w-11 shrink-0 justify-center"
              @click="deleteRole(role.id, role.name)"
            />
          </div>
        </UCard>
      </template>
    </PaginatedCards>
  </div>
</template>
