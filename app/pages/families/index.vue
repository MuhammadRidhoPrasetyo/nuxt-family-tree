<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import type { output } from 'zod'
import { familyProfileSchema } from '#shared/utils/family-profile'

definePageMeta({
  layout: 'dashboard',
  middleware: 'auth'
})

useSeoMeta({ title: 'Daftar Keluarga' })

type Family = {
  id: string
  name: string
  slug: string
  description: string | null
  visibility: 'PRIVATE' | 'INVITE_ONLY' | 'PUBLIC'
  createdAt: string
  updatedAt: string
  isShared: boolean
  role: 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER'
  memberCount: number
}

const toast = useToast()
const deletingId = ref<string | null>(null)
const searchQuery = ref('')
const accessFilter = ref<'ALL' | 'OWNED' | 'SHARED'>('ALL')

const { data, pending, error, refresh } = await useLazyFetch<{ families: Family[] }>('/api/families', {
  credentials: 'include',
  default: () => ({ families: [] })
})

const accessFilterItems = [
  { label: 'Semua pohon', value: 'ALL' },
  { label: 'Milik saya', value: 'OWNED' },
  { label: 'Dibagikan ke saya', value: 'SHARED' }
]

const searchTerm = computed(() => searchQuery.value.trim().toLowerCase())
const hasFilters = computed(() => !!searchTerm.value || accessFilter.value !== 'ALL')
const filterKey = computed(() => `${accessFilter.value}:${searchTerm.value}`)

const filteredFamilies = computed(() => {
  return data.value.families.filter((family) => {
    if (accessFilter.value === 'OWNED' && family.isShared) return false
    if (accessFilter.value === 'SHARED' && !family.isShared) return false
    if (!searchTerm.value) return true

    return (
      family.name.toLowerCase().includes(searchTerm.value) ||
      family.slug.toLowerCase().includes(searchTerm.value) ||
      (family.description?.toLowerCase().includes(searchTerm.value) ?? false)
    )
  })
})

const resetFilters = () => {
  searchQuery.value = ''
  accessFilter.value = 'ALL'
}

const dateFormatter = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'UTC' })

const visibilityMeta: Record<Family['visibility'], {
  label: string
  icon: string
  color: 'neutral' | 'warning' | 'success'
}> = {
  PRIVATE: { label: 'Pribadi', icon: 'i-lucide-lock', color: 'neutral' },
  INVITE_ONLY: { label: 'Khusus undangan', icon: 'i-lucide-mail', color: 'warning' },
  PUBLIC: { label: 'Publik', icon: 'i-lucide-globe', color: 'success' }
}

const roleMeta: Record<Family['role'], {
  label: string
  icon: string
  color: 'primary' | 'info' | 'neutral'
}> = {
  OWNER: { label: 'Pemilik', icon: 'i-lucide-crown', color: 'primary' },
  ADMIN: { label: 'Admin', icon: 'i-lucide-shield-check', color: 'info' },
  EDITOR: { label: 'Editor', icon: 'i-lucide-pencil', color: 'info' },
  VIEWER: { label: 'Viewer', icon: 'i-lucide-eye', color: 'neutral' }
}

type FamilyProfile = output<typeof familyProfileSchema>

const editOpen = ref(false)
const editingFamily = ref<Family | null>(null)
const saving = ref(false)
const editError = ref('')
const heading = useTemplateRef('heading')
const editForm = reactive<FamilyProfile>({ name: '', description: '', visibility: 'PRIVATE' })
let editTrigger: HTMLElement | null = null

const visibilityItems = (Object.keys(visibilityMeta) as Family['visibility'][]).map(value => ({
  value,
  label: visibilityMeta[value].label,
  icon: visibilityMeta[value].icon
}))

const editModalContent = {
  onCloseAutoFocus(event: Event) {
    event.preventDefault()
    const target = editTrigger?.isConnected ? editTrigger : heading.value
    target?.focus()
    editTrigger = null
  }
}

function startEdit(family: Family, event: MouseEvent) {
  editingFamily.value = family
  Object.assign(editForm, {
    name: family.name,
    description: family.description ?? '',
    visibility: family.visibility
  })
  editError.value = ''
  editTrigger = event.currentTarget as HTMLElement
  editOpen.value = true
}

async function saveFamily({ data: values }: FormSubmitEvent<FamilyProfile>) {
  const family = editingFamily.value
  if (!family || saving.value) return

  const changes: Partial<FamilyProfile> = {}
  if (values.name !== family.name.trim()) changes.name = values.name
  if (values.description !== (family.description ?? '').trim()) changes.description = values.description
  if (values.visibility !== family.visibility) changes.visibility = values.visibility

  if (!Object.keys(changes).length) {
    editOpen.value = false
    return
  }

  saving.value = true
  editError.value = ''
  try {
    const { family: updated } = await $fetch<{
      family: Pick<Family, 'name' | 'description' | 'visibility' | 'updatedAt'>
    }>(`/api/families/${family.id}`, {
      method: 'PATCH',
      body: changes,
      credentials: 'include'
    })
    data.value = {
      families: [{ ...family, ...updated }, ...data.value.families.filter(item => item.id !== family.id)]
    }
    editOpen.value = false
    toast.add({ title: 'Pohon keluarga diperbarui', color: 'success' })
  } catch {
    editError.value = 'Perubahan gagal disimpan. Coba lagi.'
  } finally {
    saving.value = false
  }
}

const deleteFamily = async (family: Family) => {
  if (!confirm(`Hapus family tree "${family.name}"?`)) {
    return
  }

  deletingId.value = family.id

  try {
    await $fetch(`/api/families/${family.id}`, {
      method: 'DELETE',
      credentials: 'include'
    })
    toast.add({ title: 'Family tree dihapus' })
    await refresh()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Family tree gagal dihapus.'
    toast.add({ title: 'Gagal menghapus', description: message, color: 'error' })
  } finally {
    deletingId.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 ref="heading" tabindex="-1" class="text-3xl font-semibold tracking-tight text-highlighted">Silsilah Keluarga</h1>
        <p class="mt-1 text-sm text-muted">Pohon keluarga milik Anda dan yang dibagikan kepada Anda.</p>
      </div>
      <UButton to="/families/create" icon="i-lucide-plus" size="lg">Buat Pohon Keluarga</UButton>
    </header>

    <div v-if="data.families.length" class="flex flex-col gap-2 sm:flex-row">
      <UInput
        v-model="searchQuery"
        aria-label="Cari pohon keluarga"
        placeholder="Cari nama, slug, atau deskripsi..."
        icon="i-lucide-search"
        size="lg"
        class="sm:w-80"
      />
      <USelect
        v-model="accessFilter"
        :items="accessFilterItems"
        aria-label="Filter kepemilikan pohon"
        size="lg"
        class="sm:w-52"
      />
    </div>

    <PaginatedCards
      :items="filteredFamilies"
      label="pohon keluarga"
      grid-class="sm:grid-cols-2 2xl:grid-cols-3"
      :pending="pending"
      :error="!!error"
      :reset-key="filterKey"
      :empty-icon="hasFilters ? 'i-lucide-search-x' : 'i-lucide-git-fork'"
      :empty-title="hasFilters ? 'Tidak ada pohon keluarga yang cocok' : 'Belum ada pohon keluarga'"
      :empty-description="hasFilters
        ? 'Ubah kata kunci pencarian atau filter akses untuk melihat daftar lainnya.'
        : 'Buat pohon pertama untuk mulai mencatat anggota dan hubungan keluarga.'"
      :empty-actions="hasFilters
        ? [{ label: 'Reset filter', color: 'neutral', variant: 'outline', icon: 'i-lucide-rotate-ccw', onClick: resetFilters }]
        : [{ label: 'Buat Pohon Keluarga', to: '/families/create', icon: 'i-lucide-plus' }]"
      @retry="refresh()"
    >
      <template #item="{ item: family }">
        <UCard
          as="article"
          class="group flex h-full flex-col overflow-hidden transition-all duration-200 hover:border-primary/40 hover:shadow-md"
          :ui="{
            header: 'px-4 py-3.5 sm:px-5',
            body: 'flex flex-1 flex-col gap-4 sm:p-5',
            footer: 'flex flex-wrap items-center gap-2 bg-elevated/40 px-4 py-2.5 sm:px-5'
          }"
        >
          <template #header>
            <div class="flex items-start gap-3.5">
              <div
                class="flex size-10 shrink-0 items-center justify-center rounded-xl ring-1"
                :class="family.isShared ? 'bg-info/10 text-info ring-info/20' : 'bg-primary/10 text-primary ring-primary/20'"
                aria-hidden="true"
              >
                <UIcon name="i-lucide-git-fork" class="size-5" />
              </div>
              <div class="min-w-0 flex-1">
                <h2 class="text-base font-semibold leading-snug wrap-anywhere text-highlighted transition-colors group-hover:text-primary sm:text-lg">
                  {{ family.name }}
                </h2>
                <p class="mt-1 inline-flex max-w-full items-center gap-1.5 font-mono text-xs text-muted">
                  <UIcon name="i-lucide-link" class="size-3.5 shrink-0" aria-hidden="true" />
                  <span class="truncate">/{{ family.slug }}</span>
                </p>
                <div class="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <UBadge
                    :icon="visibilityMeta[family.visibility].icon"
                    :color="visibilityMeta[family.visibility].color"
                    variant="subtle"
                    size="sm"
                  >
                    {{ visibilityMeta[family.visibility].label }}
                  </UBadge>
                  <UBadge
                    :icon="family.isShared ? 'i-lucide-share-2' : roleMeta[family.role].icon"
                    :color="roleMeta[family.role].color"
                    variant="subtle"
                    size="sm"
                  >
                    {{ family.isShared ? `Dibagikan · ${roleMeta[family.role].label}` : roleMeta[family.role].label }}
                  </UBadge>
                </div>
              </div>
            </div>
          </template>

          <p v-if="family.description" class="line-clamp-2 text-sm leading-relaxed wrap-anywhere text-toned">
            {{ family.description }}
          </p>
          <p v-else class="text-sm italic text-muted/75">
            Belum ada deskripsi silsilah keluarga.
          </p>

          <dl class="mt-auto grid grid-cols-2 gap-2.5 rounded-lg border border-default/70 bg-elevated/50 p-3 text-xs">
            <div class="flex items-center gap-2.5">
              <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary" aria-hidden="true">
                <UIcon name="i-lucide-users" class="size-4" />
              </span>
              <div class="min-w-0">
                <dt class="text-muted">Anggota</dt>
                <dd class="font-semibold tabular-nums text-highlighted">{{ family.memberCount }} orang</dd>
              </div>
            </div>
            <div class="flex items-center gap-2.5">
              <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-default text-muted ring-1 ring-default" aria-hidden="true">
                <UIcon name="i-lucide-clock" class="size-4" />
              </span>
              <div class="min-w-0">
                <dt class="text-muted">Diperbarui</dt>
                <dd class="truncate font-medium text-highlighted">
                  <time :datetime="family.updatedAt">{{ dateFormatter.format(new Date(family.updatedAt)) }}</time>
                </dd>
              </div>
            </div>
          </dl>

          <template #footer>
            <UButton
              :to="`/families/${family.id}`"
              icon="i-lucide-git-fork"
              trailing-icon="i-lucide-arrow-right"
              variant="soft"
              class="min-h-10"
            >
              Buka Pohon
            </UButton>
            <template v-if="!family.isShared">
              <UButton
                icon="i-lucide-pencil"
                color="neutral"
                variant="ghost"
                :aria-label="`Edit pohon ${family.name}`"
                class="min-h-11"
                @click="startEdit(family, $event)"
              >
                Edit
              </UButton>
              <UButton
                :to="`/families/${family.id}/settings`"
                icon="i-lucide-settings"
                color="neutral"
                variant="ghost"
                class="min-h-10"
              >
                Pengaturan
              </UButton>
              <UButton
                icon="i-lucide-trash-2"
                color="error"
                variant="ghost"
                :aria-label="`Hapus pohon ${family.name}`"
                :disabled="deletingId !== null"
                :loading="deletingId === family.id"
                class="ms-auto min-h-10 min-w-10 justify-center"
                @click="deleteFamily(family)"
              />
            </template>
          </template>
        </UCard>
      </template>
    </PaginatedCards>

    <UModal
      v-model:open="editOpen"
      title="Edit Pohon Keluarga"
      :description="editingFamily?.name"
      :close="!saving"
      :dismissible="!saving"
      :content="editModalContent"
    >
      <template #body>
        <UForm :schema="familyProfileSchema" :state="editForm" class="space-y-4" @submit="saveFamily">
          <UFormField label="Nama pohon keluarga" name="name" required>
            <UInput v-model="editForm.name" maxlength="150" class="w-full" />
          </UFormField>
          <UFormField label="Deskripsi" name="description">
            <UTextarea v-model="editForm.description" maxlength="2000" :rows="4" class="w-full" />
          </UFormField>
          <UFormField label="Visibilitas" name="visibility">
            <USelect v-model="editForm.visibility" :items="visibilityItems" class="w-full" />
          </UFormField>
          <UAlert v-if="editError" role="alert" color="error" variant="subtle" :title="editError" />
          <div class="flex flex-wrap justify-end gap-2">
            <UButton type="button" color="neutral" variant="ghost" :disabled="saving" class="min-h-11" @click="editOpen = false">
              Batal
            </UButton>
            <UButton type="submit" :loading="saving" class="min-h-11">Simpan Perubahan</UButton>
          </div>
        </UForm>
      </template>
    </UModal>
  </div>
</template>
