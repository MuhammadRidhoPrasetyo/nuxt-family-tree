<script setup lang="ts">
definePageMeta({
  layout: 'dashboard',
  middleware: 'auth'
})

useSeoMeta({ title: 'Anggota Keluarga' })

type Member = {
  id: string
  familyId: string
  familyName: string
  fullName: string
  nickname: string | null
  gender: 'MALE' | 'FEMALE' | 'UNKNOWN'
  isAlive: boolean
  photoUrl: string | null
  birthPlace: string | null
  birthDate: string | null
  deathPlace: string | null
  deathDate: string | null
  occupation: string | null
  education: string | null
  address: string | null
}

type MemberDetail = {
  key: string
  label: string
  value: string
  icon: string
  iconClass: string
}

const { data, pending, error, refresh } = await useLazyFetch<{ members: Member[] }>('/api/members', {
  default: () => ({ members: [] })
})
const members = computed(() => data.value?.members ?? [])

const searchQuery = ref('')
const selectedFamilyId = ref('ALL')
const searchTerm = computed(() => searchQuery.value.trim().toLowerCase())
const hasFilters = computed(() => !!searchTerm.value || selectedFamilyId.value !== 'ALL')
const filterKey = computed(() => `${selectedFamilyId.value}:${searchTerm.value}`)

const familyFilterItems = computed(() => {
  const seen = new Map<string, string>()
  for (const member of members.value) {
    if (!seen.has(member.familyId)) {
      seen.set(member.familyId, member.familyName)
    }
  }
  return [
    { label: 'Semua pohon keluarga', value: 'ALL' },
    ...Array.from(seen.entries())
      .sort((a, b) => a[1].localeCompare(b[1], 'id'))
      .map(([value, label]) => ({ label, value }))
  ]
})

const filteredMembers = computed(() => {
  return members.value.filter((member) => {
    if (selectedFamilyId.value !== 'ALL' && member.familyId !== selectedFamilyId.value) return false
    if (!searchTerm.value) return true

    return (
      member.fullName.toLowerCase().includes(searchTerm.value) ||
      (member.nickname?.toLowerCase().includes(searchTerm.value) ?? false) ||
      (member.occupation?.toLowerCase().includes(searchTerm.value) ?? false) ||
      (member.education?.toLowerCase().includes(searchTerm.value) ?? false) ||
      (member.birthPlace?.toLowerCase().includes(searchTerm.value) ?? false) ||
      member.familyName.toLowerCase().includes(searchTerm.value)
    )
  })
})

const resetFilters = () => {
  searchQuery.value = ''
  selectedFamilyId.value = 'ALL'
}

const dateFormatter = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' })

const genderMeta: Record<Member['gender'], {
  label: string
  icon: string
  color: 'info' | 'neutral'
  badgeClass?: string
  avatarRing: string
}> = {
  MALE: {
    label: 'Laki-laki',
    icon: 'i-lucide-user',
    color: 'info',
    avatarRing: 'ring-2 ring-blue-500/30'
  },
  FEMALE: {
    label: 'Perempuan',
    icon: 'i-lucide-user-round',
    color: 'neutral',
    badgeClass: 'bg-pink-500/10 text-pink-700 ring-pink-500/20 dark:text-pink-300',
    avatarRing: 'ring-2 ring-pink-500/30'
  },
  UNKNOWN: {
    label: 'Tidak diketahui',
    icon: 'i-lucide-circle-help',
    color: 'neutral',
    avatarRing: 'ring-1 ring-default'
  }
}

const getMemberDetails = (member: Member): MemberDetail[] => {
  const details: MemberDetail[] = []

  const birthParts = [
    member.birthDate ? dateFormatter.format(new Date(member.birthDate)) : null,
    member.birthPlace
  ].filter(Boolean)
  if (birthParts.length) {
    details.push({
      key: 'birth',
      label: 'Lahir',
      value: birthParts.join(' • '),
      icon: 'i-lucide-cake',
      iconClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
    })
  }

  if (!member.isAlive) {
    const deathParts = [
      member.deathDate ? dateFormatter.format(new Date(member.deathDate)) : null,
      member.deathPlace
    ].filter(Boolean)
    if (deathParts.length) {
      details.push({
        key: 'death',
        label: 'Wafat',
        value: deathParts.join(' • '),
        icon: 'i-lucide-calendar-off',
        iconClass: 'bg-default text-muted ring-1 ring-default'
      })
    }
  }

  if (member.occupation) {
    details.push({
      key: 'occupation',
      label: 'Pekerjaan',
      value: member.occupation,
      icon: 'i-lucide-briefcase',
      iconClass: 'bg-primary/10 text-primary'
    })
  }

  if (member.education) {
    details.push({
      key: 'education',
      label: 'Pendidikan',
      value: member.education,
      icon: 'i-lucide-graduation-cap',
      iconClass: 'bg-info/10 text-info'
    })
  }

  if (member.address) {
    details.push({
      key: 'address',
      label: 'Domisili',
      value: member.address,
      icon: 'i-lucide-map-pin',
      iconClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
    })
  }

  return details
}
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-3xl font-semibold tracking-tight text-highlighted">Anggota Keluarga</h1>
        <p class="mt-1 text-sm text-muted">Telusuri anggota dari pohon keluarga yang dapat Anda akses.</p>
      </div>
      <UButton to="/families" icon="i-lucide-git-fork" color="neutral" variant="outline" size="lg">
        Daftar Keluarga
      </UButton>
    </header>

    <div v-if="members.length" class="flex flex-col gap-2 sm:flex-row">
      <UInput
        v-model="searchQuery"
        aria-label="Cari anggota keluarga"
        placeholder="Cari nama, panggilan, pekerjaan, atau kota..."
        icon="i-lucide-search"
        size="lg"
        class="sm:w-80"
      />
      <USelect
        v-if="familyFilterItems.length > 2"
        v-model="selectedFamilyId"
        :items="familyFilterItems"
        aria-label="Filter pohon keluarga"
        size="lg"
        class="sm:w-56"
      />
    </div>

    <PaginatedCards
      :items="filteredMembers"
      label="anggota"
      grid-class="sm:grid-cols-2 2xl:grid-cols-3"
      :pending="pending"
      :error="!!error"
      :reset-key="filterKey"
      :empty-icon="hasFilters ? 'i-lucide-search-x' : 'i-lucide-users'"
      :empty-title="hasFilters ? 'Tidak ada anggota yang cocok' : 'Belum ada anggota'"
      :empty-description="hasFilters
        ? 'Ubah kata kunci pencarian atau pilih pohon keluarga lainnya.'
        : 'Pilih pohon dari daftar keluarga untuk mulai menambahkan anggota.'"
      :empty-actions="hasFilters
        ? [{ label: 'Reset filter', color: 'neutral', variant: 'outline', icon: 'i-lucide-rotate-ccw', onClick: resetFilters }]
        : [{ label: 'Buka Daftar Keluarga', to: '/families', icon: 'i-lucide-git-fork' }]"
      @retry="refresh()"
    >
      <template #item="{ item: member }">
        <UCard
          as="article"
          class="group flex h-full flex-col overflow-hidden transition-all duration-200 hover:border-primary/40 hover:shadow-md"
          :ui="{
            body: 'flex flex-1 flex-col gap-4 sm:p-5',
            footer: 'bg-elevated/40 px-4 py-2 sm:px-5'
          }"
        >
          <div class="flex items-start gap-3.5">
            <UAvatar
              :src="member.photoUrl || undefined"
              :alt="member.fullName"
              size="xl"
              :class="genderMeta[member.gender].avatarRing"
              aria-hidden="true"
            />
            <div class="min-w-0 flex-1">
              <h2 class="text-base font-semibold leading-snug wrap-anywhere text-highlighted transition-colors group-hover:text-primary">
                {{ member.fullName }}
              </h2>
              <p v-if="member.nickname" class="mt-0.5 flex items-center gap-1 text-xs text-muted">
                <UIcon name="i-lucide-sparkles" class="size-3.5 shrink-0 text-primary/70" aria-hidden="true" />
                <span class="wrap-anywhere">Panggilan: {{ member.nickname }}</span>
              </p>
              <div class="mt-2.5 flex flex-wrap items-center gap-1.5">
                <UBadge
                  :icon="genderMeta[member.gender].icon"
                  :color="genderMeta[member.gender].color"
                  variant="subtle"
                  size="sm"
                  :class="genderMeta[member.gender].badgeClass"
                >
                  {{ genderMeta[member.gender].label }}
                </UBadge>
                <UBadge
                  :icon="member.isAlive ? 'i-lucide-heart-pulse' : 'i-lucide-leaf'"
                  :color="member.isAlive ? 'success' : 'neutral'"
                  variant="subtle"
                  size="sm"
                >
                  {{ member.isAlive ? 'Hidup' : 'Wafat' }}
                </UBadge>
              </div>
            </div>
          </div>

          <dl v-if="getMemberDetails(member).length" class="mt-auto space-y-2.5 border-t border-default/70 pt-3.5 text-sm">
            <div v-for="detail in getMemberDetails(member)" :key="detail.key" class="flex items-start gap-2.5">
              <span class="flex size-7 shrink-0 items-center justify-center rounded-lg" :class="detail.iconClass" aria-hidden="true">
                <UIcon :name="detail.icon" class="size-3.5" />
              </span>
              <div class="min-w-0 flex-1">
                <dt class="text-[11px] font-medium tracking-wide text-muted uppercase">{{ detail.label }}</dt>
                <dd class="wrap-anywhere text-toned">{{ detail.value }}</dd>
              </div>
            </div>
          </dl>
          <p v-else class="mt-auto flex items-center gap-2 border-t border-default/70 pt-3.5 text-sm italic text-muted/80">
            <UIcon name="i-lucide-file-text" class="size-4 shrink-0" aria-hidden="true" />
            <span>Biodata tambahan belum dilengkapi.</span>
          </p>

          <template #footer>
            <UButton
              :to="`/families/${member.familyId}`"
              icon="i-lucide-git-fork"
              trailing-icon="i-lucide-arrow-right"
              color="neutral"
              variant="ghost"
              block
              class="min-h-10 justify-between"
            >
              <span class="min-w-0 flex-1 truncate text-start">
                <span class="sr-only">Buka pohon </span>{{ member.familyName }}
              </span>
            </UButton>
          </template>
        </UCard>
      </template>
    </PaginatedCards>
  </div>
</template>
