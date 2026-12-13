<script setup lang="ts">
definePageMeta({
  layout: 'admin',
  middleware: 'admin'
})

useSeoMeta({ title: 'Peran Pengguna' })

type UserWithRole = {
  id: string
  name: string
  email: string
  roleId: string | null
  roleName: string | null
}

type Role = {
  id: string
  name: string
}

const toast = useToast()
const updatingId = ref<string | null>(null)

const { data, pending, error, refresh } = await useLazyFetch<{ users: UserWithRole[], roles: Role[] }>('/api/admin/user-roles', {
  credentials: 'include',
  default: () => ({ users: [], roles: [] })
})

const roleOptions = computed(() => data.value.roles.map(role => ({ label: role.name, value: role.id })))

const changeRole = async (userId: string, roleId: string) => {
  updatingId.value = userId

  try {
    await $fetch('/api/admin/user-roles', {
      method: 'POST',
      body: { userId, roleId },
      credentials: 'include'
    })
    toast.add({ title: 'Role pengguna berhasil diperbarui' })
    await refresh()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gagal memperbarui role.'
    toast.add({ title: 'Gagal', description: message, color: 'error' })
  } finally {
    updatingId.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <header>
      <h1 class="text-3xl font-semibold tracking-tight text-highlighted">Peran Pengguna</h1>
      <p class="mt-1 text-sm text-muted">Pilih peran untuk menentukan hak akses setiap akun.</p>
    </header>

    <PaginatedCards
      :items="data.users"
      label="pengguna"
      :pending="pending"
      :error="!!error"
      grid-class="sm:grid-cols-2 2xl:grid-cols-3"
      empty-icon="i-lucide-user-cog"
      empty-title="Belum ada pengguna"
      empty-description="Tambahkan pengguna sebelum menetapkan perannya."
      :empty-actions="[{ label: 'Buka Pengguna', to: '/admin/users', color: 'neutral', variant: 'outline' }]"
      @retry="refresh()"
    >
      <template #item="{ item: userItem }">
        <UCard as="article" class="flex h-full flex-col" :ui="{ body: 'flex-1 sm:p-5', footer: 'px-4 py-3 sm:px-5' }">
          <div class="flex items-start gap-3">
            <UAvatar :alt="userItem.name" size="lg" aria-hidden="true" />
            <div class="min-w-0">
              <h2 class="font-semibold leading-tight wrap-anywhere text-highlighted">{{ userItem.name }}</h2>
              <p class="mt-1 text-sm wrap-anywhere text-muted">{{ userItem.email }}</p>
            </div>
          </div>
          <template #footer>
            <USelect
              :model-value="userItem.roleId ?? undefined"
              :items="roleOptions"
              :aria-label="`Peran untuk ${userItem.name}`"
              placeholder="USER (bawaan)"
              size="lg"
              class="w-full"
              :disabled="updatingId !== null || !roleOptions.length"
              :loading="updatingId === userItem.id"
              @update:model-value="(val) => changeRole(userItem.id, val)"
            />
          </template>
        </UCard>
      </template>
    </PaginatedCards>
  </div>
</template>
