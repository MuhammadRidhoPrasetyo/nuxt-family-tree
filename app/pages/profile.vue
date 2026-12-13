<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { z } from 'zod'
import { createUserSchema } from '#shared/utils/create-user'

definePageMeta({
  middleware: 'auth',
  layout: 'dashboard',
  title: 'Profil & Keamanan'
})

useSeoMeta({ title: 'Profil & Keamanan' })

const currentUser = useCurrentUser()
const route = useRoute()
const auth = useAuthClient()
const { data: profile, pending, error, refresh } = await useFetch('/api/profile')

const nameSchema = createUserSchema.pick({ name: true })
const emailSchema = createUserSchema.pick({ email: true })
const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Masukkan kata sandi saat ini.'),
  newPassword: createUserSchema.shape.password,
  confirmPassword: z.string()
}).refine(values => values.confirmPassword === values.newPassword, {
  path: ['confirmPassword'],
  message: 'Konfirmasi harus sama dengan kata sandi baru.'
})

const nameForm = reactive({ name: '' })
const emailForm = reactive({ email: '' })
const passwordForm = reactive({ currentPassword: '', newPassword: '', confirmPassword: '' })

watch(() => profile.value?.user, (user) => {
  if (!user) return
  nameForm.name = user.name
  if (currentUser.value?.id === user.id) {
    currentUser.value = { ...currentUser.value, ...user }
  }
}, { immediate: true })

type Section = 'name' | 'email' | 'password'
type Action = Section | 'verifyEmail'

const saving = ref<Action | null>(null)
const feedback = reactive<Partial<Record<Section, { color: 'success' | 'error', title: string }>>>({})

async function runAction(action: Action, formAction: () => Promise<string>) {
  if (saving.value) return
  const section = action === 'verifyEmail' ? 'email' : action
  saving.value = action
  delete feedback[section]

  try {
    feedback[section] = { color: 'success', title: await formAction() }
  } catch (error) {
    feedback[section] = {
      color: 'error',
      title: error instanceof Error ? error.message : 'Perubahan gagal diproses. Coba lagi.'
    }
  } finally {
    saving.value = null
  }
}

function checkAuthError(error: { code?: string, status?: number } | null, fallback: string) {
  if (!error) return
  if (error.status === 401) throw new Error('Sesi Anda sudah berakhir. Silakan masuk kembali.')
  if (error.status === 429) throw new Error('Terlalu banyak permintaan. Tunggu sebentar, lalu coba lagi.')
  if (error.code === 'INVALID_PASSWORD') throw new Error('Kata sandi saat ini salah.')
  if (error.code === 'CREDENTIAL_ACCOUNT_NOT_FOUND') throw new Error('Akun ini belum memiliki kata sandi.')
  if (error.code === 'CHANGE_EMAIL_DISABLED') throw new Error('Pengiriman email belum tersedia.')
  throw new Error(fallback)
}

function saveName({ data }: FormSubmitEvent<z.output<typeof nameSchema>>) {
  return runAction('name', async () => {
    const { error } = await auth.updateUser({ name: data.name })
    checkAuthError(error, 'Nama gagal disimpan. Coba lagi.')

    if (profile.value) {
      profile.value = { ...profile.value, user: { ...profile.value.user, name: data.name } }
    }
    return 'Nama profil diperbarui.'
  })
}

function requestEmailChange({ data }: FormSubmitEvent<z.output<typeof emailSchema>>) {
  return runAction('email', async () => {
    const address = data.email
    const currentEmail = profile.value?.user.email
    if (address === currentEmail?.toLowerCase()) throw new Error('Masukkan alamat yang berbeda dari email aktif.')

    const { error } = await auth.changeEmail({ newEmail: address, callbackURL: '/profile' })
    checkAuthError(error, 'Permintaan perubahan email gagal diproses. Coba lagi.')
    emailForm.email = ''

    if (profile.value?.emailDelivery === 'console') {
      return 'Permintaan diterima. Tautan konfirmasi untuk mode pengembangan tersedia di log server.'
    }
    return profile.value?.user.emailVerified
      ? `Permintaan diterima. Periksa ${currentEmail} untuk menyetujui perubahan ke ${address}.`
      : `Permintaan diterima. Jika alamat bisa digunakan, tautan verifikasi akan dikirim ke ${address}.`
  })
}

function verifyCurrentEmail() {
  const user = profile.value?.user
  if (!user) return

  return runAction('verifyEmail', async () => {
    const { error } = await auth.sendVerificationEmail({ email: user.email, callbackURL: '/profile' })
    checkAuthError(error, 'Permintaan verifikasi gagal diproses. Coba lagi.')
    return profile.value?.emailDelivery === 'console'
      ? 'Permintaan diterima. Tautan verifikasi untuk mode pengembangan tersedia di log server.'
      : `Permintaan diterima. Periksa tautan verifikasi di ${user.email}.`
  })
}

function savePassword({ data }: FormSubmitEvent<z.output<typeof passwordSchema>>) {
  return runAction('password', async () => {
    const { error } = await auth.changePassword({
      currentPassword: data.currentPassword,
      newPassword: data.newPassword,
      revokeOtherSessions: true
    })
    checkAuthError(error, 'Kata sandi gagal diperbarui. Coba lagi.')
    Object.assign(passwordForm, { currentPassword: '', newPassword: '', confirmPassword: '' })
    return 'Kata sandi diperbarui. Sesi di perangkat lain telah diakhiri.'
  })
}
</script>

<template>
  <div class="max-w-5xl space-y-6">
    <header>
      <h1 class="text-3xl font-semibold tracking-tight text-highlighted">Profil &amp; Keamanan</h1>
      <p class="mt-1 text-sm text-muted">Kelola nama profil dan informasi masuk akun Family Tree Anda.</p>
    </header>

    <div v-if="pending && !profile" class="grid gap-4 xl:grid-cols-2" role="status">
      <span class="sr-only">Memuat pengaturan akun</span>
      <USkeleton class="h-64 rounded-lg" />
      <USkeleton class="h-80 rounded-lg" />
    </div>

    <UAlert
      v-else-if="error"
      role="alert"
      color="error"
      variant="subtle"
      title="Gagal memuat pengaturan akun"
      :actions="[{ label: 'Coba lagi', color: 'neutral', variant: 'outline', onClick: () => refresh() }]"
    />

    <div v-else-if="profile" class="grid items-start gap-5 xl:grid-cols-2">
      <div class="min-w-0 space-y-5">
        <UCard>
          <template #header>
            <div class="flex min-w-0 items-center gap-3">
              <UAvatar :src="profile.user.image ?? undefined" :alt="profile.user.name" size="lg" aria-hidden="true" />
              <h2 class="font-semibold text-highlighted">Nama Profil</h2>
            </div>
          </template>

          <UForm :schema="nameSchema" :state="nameForm" class="space-y-4" @submit="saveName">
            <UFormField label="Nama lengkap" name="name" required>
              <UInput v-model="nameForm.name" autocomplete="name" maxlength="150" size="lg" class="w-full" />
            </UFormField>

            <UAlert v-if="feedback.name" role="status" v-bind="feedback.name" variant="subtle" />

            <UButton type="submit" :loading="saving === 'name'" :disabled="saving !== null || !nameForm.name.trim() || nameForm.name.trim() === profile.user.name" class="min-h-11">
              Simpan Nama
            </UButton>
          </UForm>
        </UCard>

        <UCard>
          <template #header>
            <h2 class="font-semibold text-highlighted">Alamat Email</h2>
          </template>

          <div class="space-y-4">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p class="min-w-0 text-sm font-medium wrap-anywhere text-highlighted">{{ profile.user.email }}</p>
              <UBadge :color="profile.user.emailVerified ? 'success' : 'warning'" variant="subtle">
                {{ profile.user.emailVerified ? 'Terverifikasi' : 'Belum terverifikasi' }}
              </UBadge>
            </div>

            <UAlert
              v-if="route.query.error && !feedback.email"
              role="alert"
              color="error"
              variant="subtle"
              title="Tautan verifikasi tidak dapat digunakan"
              description="Ajukan permintaan baru, lalu gunakan tautan terbaru."
            />
            <UAlert v-if="feedback.email" role="status" v-bind="feedback.email" variant="subtle" :ui="{ title: 'wrap-anywhere' }" />

            <p v-if="profile.emailDelivery === 'unavailable'" class="text-sm text-muted">
              Pengiriman email belum diaktifkan. Hubungi pengelola situs untuk memperbarui alamat email Anda.
            </p>
            <template v-else>
              <UButton
                v-if="!profile.user.emailVerified"
                color="neutral"
                variant="outline"
                :loading="saving === 'verifyEmail'"
                :disabled="saving !== null"
                class="min-h-11"
                @click="verifyCurrentEmail"
              >
                Verifikasi Email Aktif
              </UButton>

              <UForm :schema="emailSchema" :state="emailForm" class="space-y-4" @submit="requestEmailChange">
                <UFormField
                  label="Email baru"
                  name="email"
                  :description="profile.user.emailVerified ? 'Setujui perubahan melalui email aktif, lalu verifikasi alamat baru.' : 'Alamat baru akan digunakan setelah Anda membuka tautan verifikasi.'"
                  required
                >
                  <UInput v-model="emailForm.email" type="email" autocomplete="email" maxlength="255" size="lg" class="w-full" />
                </UFormField>

                <UButton type="submit" :loading="saving === 'email'" :disabled="saving !== null || !emailForm.email.trim()" class="min-h-11">
                  Ajukan Perubahan Email
                </UButton>
              </UForm>
            </template>
          </div>
        </UCard>
      </div>

      <UCard class="min-w-0">
        <template #header>
          <h2 class="font-semibold text-highlighted">Kata Sandi</h2>
        </template>

        <UForm v-if="profile.hasPassword" :schema="passwordSchema" :state="passwordForm" :validate-on="[]" class="space-y-4" @submit="savePassword">
          <UFormField label="Kata sandi saat ini" name="currentPassword" required>
            <UInput v-model="passwordForm.currentPassword" type="password" autocomplete="current-password" size="lg" class="w-full" />
          </UFormField>

          <UFormField label="Kata sandi baru" name="newPassword" description="Gunakan minimal 8 karakter." required>
            <UInput v-model="passwordForm.newPassword" type="password" autocomplete="new-password" size="lg" class="w-full" />
          </UFormField>

          <UFormField label="Konfirmasi kata sandi baru" name="confirmPassword" required>
            <UInput v-model="passwordForm.confirmPassword" type="password" autocomplete="new-password" size="lg" class="w-full" />
          </UFormField>

          <p class="text-sm text-muted">Mengganti kata sandi akan mengakhiri sesi di perangkat lain.</p>
          <UAlert v-if="feedback.password" role="status" v-bind="feedback.password" variant="subtle" />

          <UButton type="submit" :loading="saving === 'password'" :disabled="saving !== null" class="min-h-11">
            Ganti Kata Sandi
          </UButton>
        </UForm>
        <p v-else class="text-sm text-muted">
          Akun ini masuk melalui penyedia eksternal. Kelola kata sandi melalui penyedia tersebut.
        </p>
      </UCard>
    </div>
  </div>
</template>
