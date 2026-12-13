<script setup lang="ts">
definePageMeta({
  layout: 'admin',
  middleware: 'admin'
})

useSeoMeta({ title: 'Izin per Peran' })

type Role = {
  id: string
  name: string
  description: string | null
}

type Permission = {
  id: string
  name: string
  description: string | null
}

type Mapping = {
  id: string
  roleId: string
  permissionId: string
}

const toast = useToast()
const selectedRoleId = ref<string>()
const updatingId = ref<string | null>(null)

const { data, pending, error, refresh } = await useLazyFetch<{
  roles: Role[]
  permissions: Permission[]
  mappings: Mapping[]
}>('/api/admin/role-permissions', {
  credentials: 'include',
  default: () => ({ roles: [], permissions: [], mappings: [] })
})

const roleOptions = computed(() => data.value.roles.map(role => ({ label: role.name, value: role.id })))

watchEffect(() => {
  if (!data.value.roles.some(role => role.id === selectedRoleId.value)) {
    selectedRoleId.value = data.value.roles[0]?.id
  }
})

const assignedPermissions = computed(() => new Set(data.value.mappings
  .filter(mapping => mapping.roleId === selectedRoleId.value)
  .map(mapping => mapping.permissionId)))

const permissions = computed(() => selectedRoleId.value ? data.value.permissions : [])

const togglePermission = async (permissionId: string, event: boolean) => {
  if (!selectedRoleId.value) return
  updatingId.value = permissionId

  try {
    await $fetch('/api/admin/role-permissions', {
      method: 'POST',
      body: {
        roleId: selectedRoleId.value,
        permissionId,
        action: event ? 'assign' : 'revoke'
      },
      credentials: 'include'
    })
    toast.add({ title: 'Hak akses berhasil diperbarui' })
    await refresh()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gagal memperbarui hak akses.'
    toast.add({ title: 'Gagal', description: message, color: 'error' })
  } finally {
    updatingId.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <header>
      <h1 class="text-3xl font-semibold tracking-tight text-highlighted">Izin per Peran</h1>
      <p class="mt-1 text-sm text-muted">Pilih peran, lalu centang izin yang ingin diberikan.</p>
    </header>

    <UFormField v-if="roleOptions.length" label="Peran" class="max-w-xs">
      <USelect v-model="selectedRoleId" :items="roleOptions" :disabled="updatingId !== null" size="lg" class="w-full" />
    </UFormField>

    <PaginatedCards
      :items="permissions"
      label="izin"
      :pending="pending"
      :error="!!error"
      :reset-key="selectedRoleId"
      empty-icon="i-lucide-key"
      :empty-title="selectedRoleId ? 'Belum ada izin' : 'Belum ada peran'"
      :empty-description="selectedRoleId ? 'Tambahkan izin agar dapat diberikan kepada peran ini.' : 'Tambahkan peran sebelum mengatur hak aksesnya.'"
      :empty-actions="[{ label: selectedRoleId ? 'Buka Izin' : 'Buka Peran', to: selectedRoleId ? '/admin/permissions' : '/admin/roles', color: 'neutral', variant: 'outline' }]"
      @retry="refresh()"
    >
      <template #item="{ item: permission }">
        <UCheckbox
          :model-value="assignedPermissions.has(permission.id)"
          :label="permission.name"
          :aria-label="permission.name"
          :description="permission.description ?? undefined"
          :disabled="updatingId !== null"
          variant="card"
          size="lg"
          class="h-full min-h-16"
          :ui="{ wrapper: 'min-w-0 wrap-anywhere' }"
          @update:model-value="(val) => togglePermission(permission.id, val === true)"
        />
      </template>
    </PaginatedCards>
  </div>
</template>
