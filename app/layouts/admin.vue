<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

const navigation: NavigationMenuItem[][] = [
  [
    { label: 'Panel Admin', type: 'label' },
    { label: 'Ringkasan', icon: 'i-lucide-layout-dashboard', to: '/admin', exact: true },
    { label: 'Pengguna', icon: 'i-lucide-users', to: '/admin/users' },
    { label: 'Pengaturan Donasi', icon: 'i-lucide-wallet', to: '/admin/site-donation-settings' }
  ],
  [
    { label: 'Hak Akses', type: 'label' },
    { label: 'Peran', icon: 'i-lucide-shield', to: '/admin/roles' },
    { label: 'Izin', icon: 'i-lucide-key', to: '/admin/permissions' },
    { label: 'Peran Pengguna', icon: 'i-lucide-user-cog', to: '/admin/user-roles' },
    { label: 'Izin per Peran', icon: 'i-lucide-settings-2', to: '/admin/role-permissions' }
  ]
]
</script>

<template>
  <WorkspaceShell title="Panel Admin" home="/admin" home-label="Ringkasan admin" icon="i-lucide-shield" :navigation="navigation">
    <slot />
  </WorkspaceShell>
</template>
