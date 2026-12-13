<script setup lang="ts">
definePageMeta({
  layout: 'dashboard',
  middleware: 'auth'
})

useSeoMeta({ title: 'Undangan Masuk' })

type Invitation = {
  id: string
  email: string
  role: 'EDITOR' | 'VIEWER'
  expiredAt: string
  createdAt: string
  familyId: string
  familyName: string
  familySlug: string
  familyDescription: string | null
  familyVisibility: 'PRIVATE' | 'INVITE_ONLY' | 'PUBLIC'
  inviterName: string | null
  inviterImage: string | null
}

const toast = useToast()
const processing = ref<{ id: string, action: 'accept' | 'decline' } | null>(null)
const searchQuery = ref('')
const roleFilter = ref<'ALL' | 'EDITOR' | 'VIEWER'>('ALL')
const nowMs = useState('invitations-render-now', () => Date.now())

onMounted(() => {
  nowMs.value = Date.now()
})

const { data, pending, error, refresh } = await useLazyFetch<{ invitations: Invitation[] }>('/api/invitations', {
  credentials: 'include',
  default: () => ({ invitations: [] })
})

const roleFilterItems = [
  { label: 'Semua peran', value: 'ALL' },
  { label: 'Editor', value: 'EDITOR' },
  { label: 'Viewer', value: 'VIEWER' }
]

const searchTerm = computed(() => searchQuery.value.trim().toLowerCase())
const hasFilters = computed(() => !!searchTerm.value || roleFilter.value !== 'ALL')
const filterKey = computed(() => `${roleFilter.value}:${searchTerm.value}`)

const filteredInvitations = computed(() => {
  return data.value.invitations.filter((invite) => {
    if (roleFilter.value !== 'ALL' && invite.role !== roleFilter.value) return false
    if (!searchTerm.value) return true

    return (
      invite.familyName.toLowerCase().includes(searchTerm.value) ||
      invite.familySlug.toLowerCase().includes(searchTerm.value) ||
      (invite.inviterName?.toLowerCase().includes(searchTerm.value) ?? false) ||
      (invite.familyDescription?.toLowerCase().includes(searchTerm.value) ?? false)
    )
  })
})

const resetFilters = () => {
  searchQuery.value = ''
  roleFilter.value = 'ALL'
}

const roleMeta: Record<Invitation['role'], {
  label: string
  permission: string
  icon: string
  color: 'primary' | 'info'
  medallionClass: string
}> = {
  EDITOR: {
    label: 'Editor',
    permission: 'Dapat menambah & mengedit anggota silsilah',
    icon: 'i-lucide-pencil',
    color: 'primary',
    medallionClass: 'bg-primary/10 text-primary ring-primary/20'
  },
  VIEWER: {
    label: 'Viewer',
    permission: 'Hanya dapat melihat silsilah keluarga',
    icon: 'i-lucide-eye',
    color: 'info',
    medallionClass: 'bg-info/10 text-info ring-info/20'
  }
}

const dateFormatter = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'UTC' })
const formatDate = (dateStr: string) => dateFormatter.format(new Date(dateStr))

const isExpired = (invite: Invitation) => new Date(invite.expiredAt).getTime() < nowMs.value

const acceptInvite = async (id: string, familyName: string) => {
  processing.value = { id, action: 'accept' }
  try {
    await $fetch(`/api/invitations/${id}/accept`, {
      method: 'POST',
      credentials: 'include'
    })
    toast.add({ title: 'Undangan diterima', description: `Anda sekarang berkolaborasi di keluarga "${familyName}".` })
    await refresh()
  } catch (error: any) {
    const message = error.data?.message || 'Gagal menerima undangan.'
    toast.add({ title: 'Gagal', description: message, color: 'error' })
  } finally {
    processing.value = null
  }
}

const declineInvite = async (id: string) => {
  processing.value = { id, action: 'decline' }
  try {
    await $fetch(`/api/invitations/${id}/decline`, {
      method: 'POST',
      credentials: 'include'
    })
    toast.add({ title: 'Undangan ditolak' })
    await refresh()
  } catch (error: any) {
    const message = error.data?.message || 'Gagal menolak undangan.'
    toast.add({ title: 'Gagal', description: message, color: 'error' })
  } finally {
    processing.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-3xl font-semibold tracking-tight text-highlighted">Undangan Masuk</h1>
        <p class="mt-1 text-sm text-muted">Tinjau undangan kolaborasi untuk bergabung ke pohon keluarga lain.</p>
      </div>
      <UButton to="/families" icon="i-lucide-git-fork" color="neutral" variant="outline" size="lg">
        Daftar Keluarga
      </UButton>
    </header>

    <div v-if="data.invitations.length" class="flex flex-col gap-2 sm:flex-row">
      <UInput
        v-model="searchQuery"
        aria-label="Cari undangan"
        placeholder="Cari nama pohon atau pengundang..."
        icon="i-lucide-search"
        size="lg"
        class="sm:w-80"
      />
      <USelect
        v-model="roleFilter"
        :items="roleFilterItems"
        aria-label="Filter peran undangan"
        size="lg"
        class="sm:w-48"
      />
    </div>

    <PaginatedCards
      :items="filteredInvitations"
      label="undangan"
      grid-class="sm:grid-cols-2 2xl:grid-cols-3"
      :pending="pending"
      :error="!!error"
      :reset-key="filterKey"
      :empty-icon="hasFilters ? 'i-lucide-search-x' : 'i-lucide-mail-open'"
      :empty-title="hasFilters ? 'Tidak ada undangan yang cocok' : 'Tidak ada undangan baru'"
      :empty-description="hasFilters
        ? 'Ubah kata kunci pencarian atau filter peran untuk melihat undangan lainnya.'
        : 'Undangan kolaborasi akan muncul di sini saat diterima.'"
      :empty-actions="hasFilters
        ? [{ label: 'Reset filter', color: 'neutral', variant: 'outline', icon: 'i-lucide-rotate-ccw', onClick: resetFilters }]
        : [{ label: 'Buka Daftar Keluarga', to: '/families', icon: 'i-lucide-git-fork' }]"
      @retry="refresh()"
    >
      <template #item="{ item: invite }">
        <UCard
          as="article"
          class="group flex h-full flex-col overflow-hidden transition-all duration-200 hover:border-primary/40 hover:shadow-md"
          :ui="{
            header: 'px-4 py-3.5 sm:px-5',
            body: 'flex flex-1 flex-col gap-4 sm:p-5',
            footer: 'flex flex-wrap items-center justify-end gap-2 bg-elevated/40 px-4 py-2.5 sm:px-5'
          }"
        >
          <template #header>
            <div class="flex items-start gap-3.5">
              <div
                class="flex size-10 shrink-0 items-center justify-center rounded-xl ring-1"
                :class="isExpired(invite) ? 'bg-error/10 text-error ring-error/20' : roleMeta[invite.role].medallionClass"
                aria-hidden="true"
              >
                <UIcon :name="isExpired(invite) ? 'i-lucide-mail-x' : 'i-lucide-mail'" class="size-5" />
              </div>
              <div class="min-w-0 flex-1">
                <h2 class="text-base font-semibold leading-snug wrap-anywhere text-highlighted transition-colors group-hover:text-primary sm:text-lg">
                  {{ invite.familyName }}
                </h2>
                <p class="mt-1 inline-flex max-w-full items-center gap-1.5 font-mono text-xs text-muted">
                  <UIcon name="i-lucide-link" class="size-3.5 shrink-0" aria-hidden="true" />
                  <span class="truncate">/{{ invite.familySlug }}</span>
                </p>
                <div class="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <UBadge
                    :icon="roleMeta[invite.role].icon"
                    :color="roleMeta[invite.role].color"
                    variant="subtle"
                    size="sm"
                  >
                    {{ roleMeta[invite.role].label }}
                  </UBadge>
                  <UBadge
                    :icon="isExpired(invite) ? 'i-lucide-circle-alert' : 'i-lucide-hourglass'"
                    :color="isExpired(invite) ? 'error' : 'warning'"
                    variant="subtle"
                    size="sm"
                  >
                    {{ isExpired(invite) ? 'Kedaluwarsa' : 'Menunggu' }}
                  </UBadge>
                </div>
              </div>
            </div>
          </template>

          <p v-if="invite.familyDescription" class="line-clamp-2 text-sm leading-relaxed wrap-anywhere text-toned">
            {{ invite.familyDescription }}
          </p>
          <p v-else class="text-sm italic text-muted/75">
            Undangan kolaborasi pohon silsilah keluarga.
          </p>

          <div class="mt-auto space-y-3 rounded-lg border border-default/70 bg-elevated/50 p-3 text-xs">
            <div class="flex items-center gap-2.5">
              <UAvatar
                :src="invite.inviterImage || undefined"
                :alt="invite.inviterName || 'Pemilik keluarga'"
                size="xs"
                aria-hidden="true"
              />
              <div class="min-w-0 flex-1">
                <p class="text-muted">Diundang oleh</p>
                <p class="truncate font-semibold text-highlighted">{{ invite.inviterName || 'Pemilik keluarga' }}</p>
              </div>
            </div>

            <div class="flex items-start gap-2 border-t border-default/60 pt-2.5 text-toned">
              <UIcon name="i-lucide-shield-check" class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <span class="leading-relaxed">{{ roleMeta[invite.role].permission }}</span>
            </div>

            <dl class="grid grid-cols-2 gap-2.5 border-t border-default/60 pt-2.5">
              <div class="flex items-center gap-2">
                <UIcon name="i-lucide-calendar" class="size-3.5 shrink-0 text-muted" aria-hidden="true" />
                <div class="min-w-0">
                  <dt class="text-muted">Dikirim</dt>
                  <dd class="truncate font-medium text-highlighted">
                    <time :datetime="invite.createdAt">{{ formatDate(invite.createdAt) }}</time>
                  </dd>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <UIcon
                  name="i-lucide-clock"
                  class="size-3.5 shrink-0"
                  :class="isExpired(invite) ? 'text-error' : 'text-muted'"
                  aria-hidden="true"
                />
                <div class="min-w-0">
                  <dt class="text-muted">Berlaku hingga</dt>
                  <dd class="truncate font-medium" :class="isExpired(invite) ? 'text-error' : 'text-highlighted'">
                    <time :datetime="invite.expiredAt">{{ formatDate(invite.expiredAt) }}</time>
                  </dd>
                </div>
              </div>
            </dl>
          </div>

          <template #footer>
            <UButton
              color="error"
              variant="ghost"
              icon="i-lucide-x"
              :disabled="processing !== null"
              :loading="processing?.id === invite.id && processing.action === 'decline'"
              class="min-h-10"
              @click="declineInvite(invite.id)"
            >
              Tolak
            </UButton>
            <UButton
              variant="soft"
              icon="i-lucide-check"
              :disabled="processing !== null || isExpired(invite)"
              :loading="processing?.id === invite.id && processing.action === 'accept'"
              class="min-h-10"
              @click="acceptInvite(invite.id, invite.familyName)"
            >
              Terima
            </UButton>
          </template>
        </UCard>
      </template>
    </PaginatedCards>
  </div>
</template>
