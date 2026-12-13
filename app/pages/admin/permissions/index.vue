<script setup lang="ts">
definePageMeta({
  layout: 'admin',
  middleware: 'admin'
})

useSeoMeta({ title: 'Izin' })

type Permission = {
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

const { data, pending, error, refresh } = await useLazyFetch<{ permissions: Permission[] }>('/api/admin/permissions', {
  credentials: 'include',
  default: () => ({ permissions: [] })
})

const createPermission = async () => {
  if (!form.name.trim()) return
  loading.value = true

  try {
    await $fetch('/api/admin/permissions', {
      method: 'POST',
      body: form,
      credentials: 'include'
    })
    toast.add({ title: 'Permission berhasil ditambahkan' })
    form.name = ''
    form.description = ''
    createOpen.value = false
    await refresh()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gagal menambahkan permission.'
    toast.add({ title: 'Gagal', description: message, color: 'error' })
  } finally {
    loading.value = false
  }
}

const deletePermission = async (id: string, name: string) => {
  if (!confirm(`Hapus permission "${name}"?`)) return
  deletingId.value = id

  try {
    await $fetch(`/api/admin/permissions/${id}`, {
      method: 'DELETE',
      credentials: 'include'
    })
    toast.add({ title: 'Permission berhasil dihapus' })
    await refresh()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gagal menghapus permission.'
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
        <h1 class="text-3xl font-semibold tracking-tight text-highlighted">Izin</h1>
        <p class="mt-1 text-sm text-muted">Tentukan tindakan yang dapat diizinkan untuk suatu peran.</p>
      </div>
      <UModal v-model:open="createOpen" title="Tambah Izin" :close="!loading" :dismissible="!loading">
        <UButton icon="i-lucide-plus" size="lg">Tambah Izin</UButton>
        <template #body>
          <form class="space-y-4" @submit.prevent="createPermission">
            <UFormField label="Nama Izin" name="name" required>
              <UInput v-model="form.name" placeholder="Contoh: create:family" required class="w-full" />
            </UFormField>
            <UFormField label="Deskripsi" name="description">
              <UTextarea v-model="form.description" :rows="3" class="w-full" />
            </UFormField>
            <UButton type="submit" :loading="loading">Simpan Izin</UButton>
          </form>
        </template>
      </UModal>
    </header>

    <PaginatedCards
      :items="data.permissions"
      label="izin"
      grid-class="sm:grid-cols-2 2xl:grid-cols-3"
      :pending="pending"
      :error="!!error"
      empty-icon="i-lucide-key"
      empty-title="Belum ada izin"
      empty-description="Tambahkan izin agar dapat diterapkan ke peran pengguna."
      @retry="refresh()"
    >
      <template #item="{ item: permission }">
        <UCard as="article" class="h-full" :ui="{ body: 'sm:p-5' }">
          <div class="flex items-start gap-3">
            <UIcon name="i-lucide-key" class="mt-1 size-5 shrink-0 text-muted" />
            <div class="min-w-0 flex-1">
              <h2 class="font-semibold wrap-anywhere text-highlighted">{{ permission.name }}</h2>
              <p v-if="permission.description" class="mt-1 text-sm wrap-anywhere text-muted">{{ permission.description }}</p>
            </div>
            <UButton
              icon="i-lucide-trash-2"
              color="error"
              variant="ghost"
              :aria-label="`Hapus izin ${permission.name}`"
              :disabled="deletingId !== null"
              :loading="deletingId === permission.id"
              class="-me-2 -mt-2 min-h-11 min-w-11 shrink-0 justify-center"
              @click="deletePermission(permission.id, permission.name)"
            />
          </div>
        </UCard>
      </template>
    </PaginatedCards>
  </div>
</template>
