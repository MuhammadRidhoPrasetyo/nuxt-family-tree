<script setup lang="ts">
definePageMeta({
  layout: 'dashboard',
  middleware: 'auth'
})

useSeoMeta({ title: 'Donasi' })

type DonationMethod = {
  id: string
  type: 'BANK_TRANSFER' | 'QRIS'
  providerName: string | null
  accountName: string | null
  accountNumber: string | null
  qrImageUrl: string | null
  instructions: string | null
}

type PaidDonation = {
  id: string
  donorName: string
  isAnonymous: boolean
  amount: string
  currency: string
  paidAt: string | null
  createdAt: string
}

const currentUser = useCurrentUser()
const toast = useToast()
const submitting = ref(false)
const uploading = ref(false)

const form = reactive({
  paymentMethodId: '',
  donorName: currentUser.value?.name || '',
  donorEmail: currentUser.value?.email || '',
  isAnonymous: false,
  amount: 50000,
  transferSenderName: currentUser.value?.name || '',
  transferNote: '',
  proofFileUrl: ''
})

const { data, pending, error, refresh } = await useLazyFetch<{ methods: DonationMethod[], donations: PaidDonation[] }>('/api/donations', {
  credentials: 'include',
  default: () => ({ methods: [], donations: [] })
})

watchEffect(() => {
  const methods = data.value.methods
  if (!methods.some(method => method.id === form.paymentMethodId)) {
    form.paymentMethodId = methods[0]?.id ?? ''
  }
})

const selectedMethod = computed(() => {
  return data.value.methods.find(method => method.id === form.paymentMethodId) || null
})

const methodItems = computed(() => {
  return data.value.methods.map(method => ({
    label: `${method.providerName || method.type} (${method.type === 'QRIS' ? 'QRIS' : 'Transfer Bank'})`,
    value: method.id
  }))
})

const totalDonations = computed(() => {
  return data.value.donations.reduce((sum, donation) => sum + Number(donation.amount), 0)
})

const formatCurrency = (value: string | number, currency = 'IDR') => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0
  }).format(Number(value))
}

const formatDate = (dateStr: string | null) => {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  })
}

const getErrorMessage = (error: any, fallback: string) => {
  return error?.data?.message || error?.statusMessage || error?.message || fallback
}

const uploadProof = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  const formData = new FormData()
  formData.append('file', file)
  uploading.value = true

  try {
    const result = await $fetch<{ url: string }>('/api/donations/upload-proof', {
      method: 'POST',
      body: formData,
      credentials: 'include'
    })
    form.proofFileUrl = result.url
    toast.add({ title: 'Bukti transfer berhasil diunggah' })
  } catch (error) {
    toast.add({ title: 'Gagal upload', description: getErrorMessage(error, 'Gagal mengunggah bukti transfer.'), color: 'error' })
  } finally {
    uploading.value = false
    input.value = ''
  }
}

const submitDonation = async () => {
  if (!form.paymentMethodId) {
    toast.add({ title: 'Pilih metode donasi terlebih dahulu', color: 'warning' })
    return
  }

  if (!form.proofFileUrl) {
    toast.add({ title: 'Upload bukti transfer terlebih dahulu', color: 'warning' })
    return
  }

  submitting.value = true

  try {
    await $fetch('/api/donations', {
      method: 'POST',
      body: form,
      credentials: 'include'
    })
    toast.add({ title: 'Donasi berhasil dikirim', description: 'Bukti transfer Anda menunggu verifikasi admin.' })
    form.amount = 50000
    form.transferNote = ''
    form.proofFileUrl = ''
    await refresh()
  } catch (error) {
    toast.add({ title: 'Gagal mengirim donasi', description: getErrorMessage(error, 'Gagal mengirim konfirmasi donasi.'), color: 'error' })
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-3xl font-semibold tracking-tight text-highlighted">Donasi</h1>
        <p class="mt-1 text-sm text-muted">Dukung operasional Family Tree agar tetap gratis digunakan.</p>
      </div>
      <dl v-if="!pending && !error" class="flex items-center gap-3 rounded-lg bg-elevated/60 px-4 py-3">
        <UIcon name="i-lucide-heart-handshake" class="size-6 shrink-0 text-muted" />
        <div>
          <dt class="text-sm text-muted">Total donasi terverifikasi</dt>
          <dd class="text-xl font-semibold tabular-nums text-highlighted">{{ formatCurrency(totalDonations) }}</dd>
        </div>
      </dl>
    </header>

    <div v-if="pending" class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(19rem,24rem)]" role="status">
      <span class="sr-only">Memuat metode dan riwayat donasi</span>
      <USkeleton class="h-80 w-full" />
      <USkeleton class="h-80 w-full" />
    </div>

    <UEmpty
      v-else-if="error"
      role="alert"
      icon="i-lucide-circle-alert"
      title="Gagal memuat data donasi"
      :actions="[{ label: 'Coba lagi', color: 'neutral', variant: 'outline', onClick: () => refresh() }]"
    />

    <div v-else class="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(19rem,24rem)] xl:grid-rows-[auto_1fr]">
      <section aria-labelledby="donation-methods-heading">
        <h2 id="donation-methods-heading" class="mb-3 text-lg font-semibold text-highlighted">Metode Donasi</h2>
        <PaginatedCards
          :items="data.methods"
          label="metode donasi"
          :page-size="4"
          empty-icon="i-lucide-wallet"
          empty-title="Belum ada metode aktif"
          empty-description="Konfirmasi donasi tersedia setelah metode pembayaran diaktifkan."
        >
          <template #item="{ item: method }">
            <button
              type="button"
              :aria-pressed="form.paymentMethodId === method.id"
              class="h-full w-full rounded-lg border border-default p-4 text-left transition-colors hover:bg-elevated/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-pressed:border-primary aria-pressed:bg-elevated/60 sm:p-5"
              @click="form.paymentMethodId = method.id"
            >
              <span class="flex items-start gap-3">
                <UIcon :name="method.type === 'QRIS' ? 'i-lucide-qr-code' : 'i-lucide-landmark'" class="mt-0.5 size-5 shrink-0 text-muted" />
                <span class="min-w-0 flex-1">
                  <span class="block font-semibold leading-tight wrap-anywhere text-highlighted">{{ method.providerName || (method.type === 'QRIS' ? 'QRIS' : 'Transfer Bank') }}</span>
                  <span v-if="method.providerName" class="mt-1 block text-sm text-muted">{{ method.type === 'QRIS' ? 'QRIS' : 'Transfer Bank' }}</span>
                </span>
                <UIcon v-if="form.paymentMethodId === method.id" name="i-lucide-check" class="size-5 shrink-0 text-highlighted" />
              </span>
              <span v-if="method.accountName || method.accountNumber || method.instructions" class="mt-3 block space-y-1 text-sm wrap-anywhere text-muted">
                <span v-if="method.accountName" class="block">{{ method.accountName }}</span>
                <span v-if="method.accountNumber" class="block font-semibold tabular-nums text-highlighted">{{ method.accountNumber }}</span>
                <span v-if="method.instructions" class="line-clamp-2">{{ method.instructions }}</span>
              </span>
            </button>
          </template>
        </PaginatedCards>
      </section>

      <UCard class="xl:col-start-2 xl:row-span-2 xl:row-start-1">
        <template #header>
          <h2 class="font-semibold text-highlighted">Konfirmasi Donasi</h2>
        </template>

        <form class="space-y-4" @submit.prevent="submitDonation">
          <UFormField label="Metode Donasi" required>
            <USelect v-model="form.paymentMethodId" :items="methodItems" class="w-full" :disabled="!data.methods.length" />
          </UFormField>

          <div v-if="selectedMethod" class="rounded-xl border border-default bg-elevated/30 p-4 text-sm">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0 wrap-anywhere">
                <p class="font-semibold text-highlighted">{{ selectedMethod.providerName || selectedMethod.type }}</p>
                <p v-if="selectedMethod.accountName" class="text-muted">Atas nama: {{ selectedMethod.accountName }}</p>
                <p v-if="selectedMethod.accountNumber" class="text-highlighted font-semibold">{{ selectedMethod.accountNumber }}</p>
              </div>
              <img
                v-if="selectedMethod.qrImageUrl"
                :src="selectedMethod.qrImageUrl"
                alt="Kode QRIS donasi"
                width="112"
                height="112"
                class="size-28 rounded-lg border border-default bg-white object-contain"
              >
            </div>
            <p v-if="selectedMethod.instructions" class="mt-3 whitespace-pre-line text-muted">
              {{ selectedMethod.instructions }}
            </p>
          </div>

          <UFormField label="Nama Donatur" required>
            <UInput v-model="form.donorName" placeholder="Nama yang akan dicatat" class="w-full" />
          </UFormField>

          <UFormField label="Email">
            <UInput v-model="form.donorEmail" type="email" placeholder="email@example.com" class="w-full" />
          </UFormField>

          <UCheckbox v-model="form.isAnonymous" label="Tampilkan sebagai anonim" />

          <UFormField label="Nominal Donasi" required>
            <UInput v-model.number="form.amount" type="number" min="1" class="w-full" />
          </UFormField>

          <UFormField label="Nama Pengirim Transfer">
            <UInput v-model="form.transferSenderName" placeholder="Nama pada rekening/e-wallet" class="w-full" />
          </UFormField>

          <UFormField label="Catatan">
            <UTextarea v-model="form.transferNote" placeholder="Catatan opsional" :rows="3" class="w-full" />
          </UFormField>

          <UFormField label="Bukti Transfer" required>
            <div class="space-y-2">
              <UInput type="file" accept="image/jpeg,image/png,image/gif,image/webp,application/pdf" class="w-full" :disabled="uploading" @change="uploadProof" />
              <p v-if="form.proofFileUrl" class="text-xs text-success">Bukti transfer sudah diunggah.</p>
            </div>
          </UFormField>

          <UButton type="submit" block :loading="submitting" :disabled="!data.methods.length || uploading" icon="i-lucide-send">
            Kirim Konfirmasi Donasi
          </UButton>
        </form>
      </UCard>

      <section aria-labelledby="verified-donations-heading">
        <h2 id="verified-donations-heading" class="mb-3 text-lg font-semibold text-highlighted">Donasi Terverifikasi</h2>
        <PaginatedCards
          :items="data.donations"
          label="donasi"
          empty-icon="i-lucide-heart-handshake"
          empty-title="Belum ada donasi terverifikasi"
          empty-description="Donasi tampil di sini setelah bukti transfer diverifikasi."
        >
          <template #item="{ item: donation }">
            <UCard as="article" class="h-full" :ui="{ body: 'space-y-3 sm:p-5' }">
              <p class="text-xl font-semibold tracking-tight wrap-anywhere tabular-nums text-highlighted">{{ formatCurrency(donation.amount, donation.currency) }}</p>
              <div>
                <h3 class="text-sm font-medium wrap-anywhere text-highlighted">{{ donation.isAnonymous ? 'Anonim' : donation.donorName }}</h3>
                <time :datetime="donation.paidAt || donation.createdAt" class="text-sm text-muted">{{ formatDate(donation.paidAt || donation.createdAt) }}</time>
              </div>
            </UCard>
          </template>
        </PaginatedCards>
      </section>
    </div>
  </div>
</template>
