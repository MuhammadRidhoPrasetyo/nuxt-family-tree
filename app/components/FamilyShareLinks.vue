<script setup lang="ts">
type ShareLink = { id: string, token: string, createdAt: string, expiresAt: string | null, revokedAt: string | null }
const props = defineProps<{ familyId: string }>()
const toast = useToast()
const open = ref(false)
const duration = ref('1h')
const busy = ref(false)
const now = ref(Date.now())
const router = useRouter()
const browserOrigin = ref('')
const endpoint = computed(() => `/api/families/${props.familyId}/share-links`)
const { data, status, error, refresh } = await useFetch<{ links: ShareLink[] }>(endpoint, { immediate: false, watch: false })
watch(open, async (value) => { if (value) { now.value = Date.now(); await refresh() } })
const linkURL = (token: string) => browserOrigin.value
  ? new URL(router.resolve({ path: `/share/${token}` }).href, browserOrigin.value).href
  : ''
const formatDate = (value: string) => new Date(value).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
const linkStatus = (link: { revokedAt: string | null, expiresAt: string | null }) => link.revokedAt ? 'Dicabut' : link.expiresAt && new Date(link.expiresAt).getTime() <= now.value ? 'Kedaluwarsa' : 'Aktif'
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  browserOrigin.value = window.location.origin
  timer = setInterval(() => { now.value = Date.now() }, 10000)
})
onBeforeUnmount(() => clearInterval(timer))
async function copy(token: string) {
  try {
    await navigator.clipboard.writeText(linkURL(token))
    toast.add({ title: 'Tautan berhasil disalin', color: 'success' })
  } catch {
    toast.add({ title: 'Gagal menyalin tautan', description: 'Salin tautan dari kolom yang tersedia.', color: 'error' })
  }
}
async function createLink() {
  busy.value = true
  try {
    await $fetch(endpoint.value, { method: 'POST', body: { duration: duration.value } })
    await refresh()
    toast.add({ title: 'Tautan publik berhasil dibuat', color: 'success' })
  } catch (err: any) {
    toast.add({ title: 'Gagal membuat tautan', description: err.data?.message || err.message, color: 'error' })
  } finally { busy.value = false }
}
async function revoke(id: string) {
  busy.value = true
  try {
    await $fetch(`${endpoint.value}/${id}`, { method: 'DELETE' })
    await refresh()
    toast.add({ title: 'Tautan telah dicabut', color: 'success' })
  } catch (err: any) {
    toast.add({ title: 'Gagal mencabut tautan', description: err.data?.message || err.message, color: 'error' })
  } finally { busy.value = false }
}
</script>

<template>
  <UModal v-model:open="open" title="Bagikan Keluarga" description="Siapa pun yang memiliki tautan dapat melihat canvas tanpa login. Akses hanya lihat dan mengikuti pengaturan privasi keluarga." :ui="{ content: 'max-w-xl' }">
    <UButton icon="i-lucide-link" color="neutral" variant="outline">Share Link</UButton>
    <template #body>
      <div class="space-y-6">
        <div class="flex items-end gap-3">
          <UFormField label="Masa berlaku tautan" class="flex-1">
            <USelect v-model="duration" :items="[{ label: '1 jam', value: '1h' }, { label: '2 jam', value: '2h' }, { label: 'Selamanya', value: 'forever' }]" class="w-full" />
          </UFormField>
          <UButton :loading="busy" @click="createLink">Buat Tautan</UButton>
        </div>
        <div class="space-y-3">
          <h2 class="font-semibold">Riwayat Share Link</h2>
          <p v-if="status === 'pending'" class="text-sm text-muted">Memuat riwayat…</p>
          <div v-else-if="error" class="space-y-2">
            <p class="text-sm text-error">Gagal memuat riwayat tautan.</p>
            <UButton variant="outline" @click="refresh()">Coba Lagi</UButton>
          </div>
          <p v-else-if="!data?.links.length" class="text-sm text-muted">Belum ada tautan yang dibagikan.</p>
          <div v-else class="max-h-96 overflow-y-auto space-y-3">
            <div v-for="link in data.links" :key="link.id" class="rounded-xl border border-default p-3 space-y-2">
              <div class="flex items-center justify-between gap-2">
                <p class="text-xs text-muted">Dibuat {{ formatDate(link.createdAt) }}</p>
                <UBadge :color="linkStatus(link) === 'Aktif' ? 'success' : 'neutral'" variant="subtle">{{ linkStatus(link) }}</UBadge>
              </div>
              <UInput :model-value="linkURL(link.token)" readonly aria-label="Tautan publik keluarga" class="w-full" />
              <p class="text-xs text-muted">{{ link.expiresAt ? `Berlaku hingga ${formatDate(link.expiresAt)}` : 'Berlaku selamanya' }}</p>
              <p v-if="link.revokedAt" class="text-xs text-muted">Dicabut {{ formatDate(link.revokedAt) }}</p>
              <div v-if="linkStatus(link) === 'Aktif'" class="flex gap-2">
                <UButton size="xs" icon="i-lucide-copy" variant="outline" @click="copy(link.token)">Salin Tautan</UButton>
                <UButton size="xs" color="error" variant="subtle" :disabled="busy" @click="revoke(link.id)">Cabut Tautan</UButton>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </UModal>
</template>
