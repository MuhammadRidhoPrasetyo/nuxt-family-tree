export default defineNuxtRouteMiddleware(async (to) => {
  const currentUser = useCurrentUser()

  if (!currentUser.value) {
    const { data } = await useFetch<{ user: CurrentUser | null }>('/api/me', {
      credentials: 'include'
    })

    currentUser.value = data.value?.user ?? null
  }

  if (!currentUser.value) {
    return navigateTo('/login')
  }

  if (to.name === 'profile') {
    setPageLayout(currentUser.value.role === 'ADMIN' ? 'admin' : 'dashboard')
    return
  }

  if (currentUser.value.role === 'ADMIN') {
    return navigateTo('/admin')
  }
})
