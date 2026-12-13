<script setup lang="ts">
definePageMeta({
  layout: 'admin',
  middleware: 'admin'
})

useSeoMeta({ title: 'Pengaturan Donasi' })

type SiteDonationSetting = {
  id: string
  type: 'BANK_TRANSFER' | 'QRIS'
  providerName: string | null
  accountName: string | null
  accountNumber: string | null
  qrImageUrl: string | null
  instructions: string | null
  isActive: boolean
  createdBy: string | null
  createdAt: string
  updatedAt: string
}

const currentUser = useCurrentUser()
const toast = useToast()

if (currentUser.value?.role !== 'ADMIN') {
  throw createError({
    statusCode: 403,
    statusMessage: 'Forbidden'
  })
}

const defaultForm = () => ({
  type: 'BANK_TRANSFER' as 'BANK_TRANSFER' | 'QRIS',
  providerName: '',
  accountName: '',
  accountNumber: '',
  qrImageUrl: '',
  instructions: '',
  isActive: true
})

const form = ref(defaultForm())
const formOpen = ref(false)
const editingId = ref<string | null>(null)
const saving = ref(false)
const deletingId = ref<string | null>(null)
let editTrigger: HTMLElement | null = null

const modalContent = {
  onCloseAutoFocus(event: Event) {
    if (editTrigger?.isConnected) {
      event.preventDefault()
      editTrigger.focus()
    }
    editTrigger = null
  }
}

const typeItems = [
  { label: 'Bank Transfer', value: 'BANK_TRANSFER' },
  { label: 'QRIS', value: 'QRIS' }
]

const getErrorMessage = (error: any, fallback: string) => {
  return error?.data?.message || error?.statusMessage || error?.message || fallback
}

const updateType = (value: unknown) => {
  const normalized = typeof value === 'string'
    ? value
    : ((value as { value?: string } | null)?.value ?? 'BANK_TRANSFER')

  form.value.type = normalized === 'QRIS' ? 'QRIS' : 'BANK_TRANSFER'
}

const { data, pending, error, refresh } = await useLazyFetch<{ settings: SiteDonationSetting[] }>('/api/admin/site-donation-settings', {
  credentials: 'include',
  default: () => ({ settings: [] })
})

const resetForm = () => {
  editingId.value = null
  Object.assign(form.value, defaultForm())
}

const submitForm = async () => {
  saving.value = true

  try {
    if (editingId.value) {
      await $fetch(`/api/admin/site-donation-settings/${editingId.value}`, {
        method: 'PATCH',
        body: form.value,
        credentials: 'include'
      })
      toast.add({ title: 'Site donation setting berhasil diperbarui' })
    } else {
      await $fetch('/api/admin/site-donation-settings', {
        method: 'POST',
        body: form.value,
        credentials: 'include'
      })
      toast.add({ title: 'Site donation setting berhasil ditambahkan' })
    }

    formOpen.value = false
    await refresh()
  } catch (error) {
    toast.add({ title: 'Gagal', description: getErrorMessage(error, 'Gagal menyimpan site donation setting.'), color: 'error' })
  } finally {
    saving.value = false
  }
}

const startEdit = (setting: SiteDonationSetting, event: MouseEvent) => {
  editTrigger = event.currentTarget as HTMLElement
  editingId.value = setting.id
  form.value.type = setting.type
  form.value.providerName = setting.providerName || ''
  form.value.accountName = setting.accountName || ''
  form.value.accountNumber = setting.accountNumber || ''
  form.value.qrImageUrl = setting.qrImageUrl || ''
  form.value.instructions = setting.instructions || ''
  form.value.isActive = setting.isActive
  formOpen.value = true
}

const removeSetting = async (setting: SiteDonationSetting) => {
  if (!confirm(`Hapus metode "${setting.providerName || setting.type}"?`)) return
  deletingId.value = setting.id

  try {
    await $fetch(`/api/admin/site-donation-settings/${setting.id}`, {
      method: 'DELETE',
      credentials: 'include'
    })
    toast.add({ title: 'Site donation setting berhasil dihapus' })
    if (editingId.value === setting.id) {
      resetForm()
    }
    await refresh()
  } catch (error) {
    toast.add({ title: 'Gagal', description: getErrorMessage(error, 'Gagal menghapus site donation setting.'), color: 'error' })
  } finally {
    deletingId.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-3xl font-semibold tracking-tight text-highlighted">Pengaturan Donasi</h1>
        <p class="mt-1 text-sm text-muted">Kelola rekening bank dan QRIS yang tersedia di halaman donasi.</p>
      </div>
      <UModal
        v-model:open="formOpen"
        :title="editingId ? 'Edit Metode Donasi' : 'Tambah Metode Donasi'"
        :close="!saving"
        :dismissible="!saving"
        :content="modalContent"
      >
        <UButton icon="i-lucide-plus" size="lg" @click="resetForm">Tambah Metode</UButton>

        <template #body>
          <form class="space-y-4" @submit.prevent="submitForm">
            <UFormField label="Tipe" required>
              <USelect
                :model-value="form.type"
                :items="typeItems"
                class="w-full"
                @update:model-value="updateType"
              />
            </UFormField>

            <UFormField label="Nama Penyedia">
              <UInput v-model="form.providerName" class="w-full" />
            </UFormField>

            <UFormField v-if="form.type === 'BANK_TRANSFER'" label="Nama Pemilik Rekening">
              <UInput v-model="form.accountName" class="w-full" />
            </UFormField>

            <UFormField v-if="form.type === 'BANK_TRANSFER'" label="Nomor Rekening">
              <UInput v-model="form.accountNumber" class="w-full" />
            </UFormField>

            <UFormField v-if="form.type === 'QRIS'" label="URL Gambar QRIS">
              <UInput v-model="form.qrImageUrl" placeholder="https://..." class="w-full" />
            </UFormField>

            <UFormField label="Instruksi">
              <UTextarea v-model="form.instructions" :rows="4" class="w-full" />
            </UFormField>

            <UCheckbox v-model="form.isActive" label="Aktifkan metode ini" />

            <UButton type="submit" block :loading="saving" icon="i-lucide-save">
              {{ editingId ? 'Simpan Perubahan' : 'Tambah Metode' }}
            </UButton>
          </form>
        </template>
      </UModal>
    </header>

    <PaginatedCards
      :items="data.settings"
      label="metode donasi"
      :pending="pending"
      :error="!!error"
      empty-icon="i-lucide-wallet"
      empty-title="Belum ada metode donasi"
      empty-description="Tambahkan rekening bank atau QRIS untuk menerima donasi."
      @retry="refresh()"
    >
      <template #item="{ item: setting }">
        <UCard as="article" class="flex h-full flex-col" :ui="{ body: 'flex-1 space-y-3 sm:p-5', footer: 'flex flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-5' }">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex min-w-0 items-start gap-3">
              <UIcon :name="setting.type === 'QRIS' ? 'i-lucide-qr-code' : 'i-lucide-landmark'" class="mt-0.5 size-5 shrink-0 text-muted" />
              <div class="min-w-0">
                <h2 class="font-semibold leading-tight wrap-anywhere text-highlighted">{{ setting.providerName || (setting.type === 'QRIS' ? 'QRIS' : 'Transfer Bank') }}</h2>
                <p v-if="setting.providerName" class="mt-1 text-sm text-muted">{{ setting.type === 'QRIS' ? 'QRIS' : 'Transfer Bank' }}</p>
              </div>
            </div>
            <UBadge :color="setting.isActive ? 'success' : 'neutral'" variant="subtle">{{ setting.isActive ? 'Aktif' : 'Nonaktif' }}</UBadge>
          </div>
          <div v-if="setting.accountName || setting.accountNumber || setting.qrImageUrl" class="space-y-1 text-sm wrap-anywhere">
            <p v-if="setting.accountName" class="text-muted">{{ setting.accountName }}</p>
            <p v-if="setting.accountNumber" class="font-medium tabular-nums text-highlighted">{{ setting.accountNumber }}</p>
            <p v-if="setting.qrImageUrl" class="text-muted">{{ setting.qrImageUrl }}</p>
          </div>
          <p v-if="setting.instructions" class="text-sm wrap-anywhere whitespace-pre-line text-muted">{{ setting.instructions }}</p>

          <template #footer>
            <UButton color="neutral" variant="ghost" icon="i-lucide-pencil" class="min-h-11" @click="startEdit(setting, $event)">Edit Metode</UButton>
            <UButton
              color="error"
              variant="ghost"
              icon="i-lucide-trash-2"
              :aria-label="`Hapus metode ${setting.providerName || setting.type}`"
              :disabled="deletingId !== null"
              :loading="deletingId === setting.id"
              class="min-h-11 min-w-11 justify-center"
              @click="removeSetting(setting)"
            />
          </template>
        </UCard>
      </template>
    </PaginatedCards>
  </div>
</template>
