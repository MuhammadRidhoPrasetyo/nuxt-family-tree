<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

const currentUser = useCurrentUser()

const navigation = computed<NavigationMenuItem[][]>(() => [
  [
    { label: 'Silsilah Keluarga', type: 'label' },
    { label: 'Dashboard', icon: 'i-lucide-layout-dashboard', to: '/dashboard', exact: true },
    { label: 'Keluarga', icon: 'i-lucide-git-fork', to: '/families' },
    { label: 'Anggota', icon: 'i-lucide-users', to: '/members' },
    { label: 'Undangan', icon: 'i-lucide-send', to: '/invitations' }
  ],
  [
    { label: 'Situs', type: 'label' },
    { label: 'Donasi', icon: 'i-lucide-heart-handshake', to: '/donations' },
    ...(currentUser.value?.role === 'ADMIN'
      ? [
          { label: 'Panel Admin', icon: 'i-lucide-shield', to: '/admin' },
          { label: 'Pengaturan Donasi', icon: 'i-lucide-wallet', to: '/admin/site-donation-settings' }
        ]
      : [])
  ]
])
</script>

<template>
  <WorkspaceShell title="Family Tree" home="/dashboard" home-label="Dashboard Family Tree" icon="i-lucide-git-fork" :navigation="navigation">
    <slot />
  </WorkspaceShell>
</template>
