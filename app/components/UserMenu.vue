<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

const currentUser = useCurrentUser()
const authClient = useAuthClient()
const toast = useToast()
const appConfig = useAppConfig()

const colors = ['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose']
const neutrals = ['slate', 'gray', 'zinc', 'neutral', 'stone']

const logout = async () => {
  await authClient.signOut()
  currentUser.value = null
  toast.add({ title: 'Anda sudah logout' })
  await navigateTo('/login')
}

const user = computed(() => ({
  name: currentUser.value?.name || 'User',
  avatar: currentUser.value?.image
    ? { src: currentUser.value.image, alt: currentUser.value.name || 'User' }
    : { alt: currentUser.value?.name || 'User' }
}))

const items = computed<DropdownMenuItem[][]>(() => ([
  [
    {
      type: 'label',
      label: user.value.name,
      avatar: user.value.avatar
    }
  ],
  [
    {
      label: 'Profil & Keamanan',
      icon: 'i-lucide-user-round',
      to: '/profile'
    }
  ],
  [
    {
      label: 'Warna Tema',
      icon: 'i-lucide-palette',
      children: [
        {
          label: 'Utama',
          slot: 'chip',
          chip: appConfig.ui.colors.primary,
          content: {
            align: 'center',
            collisionPadding: 16
          },
          children: colors.map(color => ({
            label: color,
            chip: color,
            slot: 'chip',
            checked: appConfig.ui.colors.primary === color,
            type: 'checkbox',
            onSelect: (e: Event) => {
              e.preventDefault()
              appConfig.ui.colors.primary = color
            }
          }))
        },
        {
          label: 'Neutral',
          slot: 'chip',
          chip: appConfig.ui.colors.neutral === 'neutral' ? 'old-neutral' : appConfig.ui.colors.neutral,
          content: {
            align: 'end',
            collisionPadding: 16
          },
          children: neutrals.map(color => ({
            label: color,
            chip: color === 'neutral' ? 'old-neutral' : color,
            slot: 'chip',
            type: 'checkbox',
            checked: appConfig.ui.colors.neutral === color,
            onSelect: (e: Event) => {
              e.preventDefault()
              appConfig.ui.colors.neutral = color
            }
          }))
        }
      ]
    }
  ],
  [
    {
      label: 'Keluar',
      icon: 'i-lucide-log-out',
      onSelect: logout
    }
  ]
]))
</script>

<template>
  <UDropdownMenu
    :items="items"
    :content="{ align: 'end', sideOffset: 8, collisionPadding: 12 }"
    :ui="{ content: 'min-w-56' }"
  >
    <UButton
      color="neutral"
      variant="ghost"
      :aria-label="`Menu akun ${user.name}`"
      class="min-h-11 min-w-11 shrink-0 justify-center data-[state=open]:bg-elevated"
    >
      <UAvatar v-bind="user.avatar" size="sm" aria-hidden="true" />
      <span class="hidden max-w-36 truncate sm:block">{{ user.name }}</span>
      <UIcon name="i-lucide-chevron-down" class="hidden size-4 text-muted sm:block" />
    </UButton>

    <template #chip-leading="{ item }">
      <div class="inline-flex items-center justify-center shrink-0 size-5">
        <span
          class="rounded-full ring ring-bg bg-(--chip-light) dark:bg-(--chip-dark) size-2"
          :style="{
            '--chip-light': `var(--color-${(item as any).chip}-500)`,
            '--chip-dark': `var(--color-${(item as any).chip}-400)`
          }"
        />
      </div>
    </template>
  </UDropdownMenu>
</template>
