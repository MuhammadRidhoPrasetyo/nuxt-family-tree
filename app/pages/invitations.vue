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
  familyName: string
  inviterName: string | null
}

const toast = useToast()
const processing = ref<{ id: string, action: 'accept' | 'decline' } | null>(null)

const { data, pending, error, refresh } = await useLazyFetch<{ invitations: Invitation[] }>('/api/invitations', {
  credentials: 'include',
  default: () => ({ invitations: [] })
})

const roleLabel = {
  EDITOR: 'Editor (Bisa mengedit)',
  VIEWER: 'Viewer (Hanya melihat)'
}

const formatDate = (dateStr: string) => {
  return new Date(dateStr).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })
}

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
    <header>
      <h1 class="text-3xl font-semibold tracking-tight text-highlighted">Undangan Masuk</h1>
      <p class="mt-1 text-sm text-muted">Tinjau undangan untuk bergabung ke pohon keluarga lain.</p>
    </header>

    <PaginatedCards
      :items="data.invitations"
      label="undangan"
      :pending="pending"
      :error="!!error"
      empty-icon="i-lucide-mail-open"
      empty-title="Tidak ada undangan baru"
      empty-description="Undangan kolaborasi akan muncul di sini saat diterima."
      @retry="refresh()"
    >
      <template #item="{ item: invite }">
        <UCard as="article" class="flex h-full flex-col" :ui="{ body: 'flex-1 sm:p-5', footer: 'flex flex-wrap justify-end gap-2 px-4 py-2 sm:px-5' }">
          <div class="flex items-start gap-3">
            <UIcon name="i-lucide-mail" class="mt-0.5 size-5 shrink-0 text-muted" />
            <div class="min-w-0">
              <h2 class="text-lg font-semibold leading-tight wrap-anywhere text-highlighted">{{ invite.familyName }}</h2>
              <p class="mt-1 text-sm wrap-anywhere text-muted">Dari {{ invite.inviterName || 'pemilik keluarga' }}</p>
            </div>
          </div>
          <div class="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
            <UBadge color="neutral" variant="subtle">{{ roleLabel[invite.role] }}</UBadge>
            <p class="text-sm text-muted">Berlaku sampai <time :datetime="invite.expiredAt">{{ formatDate(invite.expiredAt) }}</time></p>
          </div>

          <template #footer>
            <UButton
              color="error"
              variant="ghost"
              icon="i-lucide-x"
              :disabled="processing !== null"
              :loading="processing?.id === invite.id && processing.action === 'decline'"
              class="min-h-11"
              @click="declineInvite(invite.id)"
            >
              Tolak
            </UButton>
            <UButton
              variant="soft"
              icon="i-lucide-check"
              :disabled="processing !== null"
              :loading="processing?.id === invite.id && processing.action === 'accept'"
              class="min-h-11"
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
