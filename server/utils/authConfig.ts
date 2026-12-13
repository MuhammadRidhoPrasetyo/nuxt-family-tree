import type { H3Event } from 'h3'
import type { EmailTransport } from './authEmail'

export function getAuthConfig(event: H3Event) {
  const config = useRuntimeConfig(event)
  const env = event.context.cloudflare?.env as Record<string, string | undefined> | undefined
  const apiKey = (env?.NUXT_RESEND_API_KEY || config.resendApiKey).trim()
  const from = (env?.NUXT_AUTH_EMAIL_FROM || config.authEmailFrom).trim()
  const mode: EmailTransport['mode'] = apiKey && from ? 'email' : process.env.NODE_ENV === 'production' ? 'unavailable' : 'console'

  return {
    origin: (env?.NUXT_PUBLIC_BETTER_AUTH_URL || env?.BETTER_AUTH_URL || config.public.betterAuthUrl).replace(/\/$/, ''),
    secret: env?.NUXT_BETTER_AUTH_SECRET || env?.BETTER_AUTH_SECRET || config.betterAuthSecret,
    email: { apiKey, from, mode },
    googleClientId: env?.NUXT_GOOGLE_CLIENT_ID || env?.GOOGLE_CLIENT_ID || config.googleClientId,
    googleClientSecret: env?.NUXT_GOOGLE_CLIENT_SECRET || env?.GOOGLE_CLIENT_SECRET || config.googleClientSecret,
    trustedOrigins: (env?.NUXT_BETTER_AUTH_TRUSTED_ORIGINS || env?.BETTER_AUTH_TRUSTED_ORIGINS || config.betterAuthTrustedOrigins)
      .split(',')
      .map(origin => origin.trim().replace(/\/$/, ''))
      .filter(Boolean)
  }
}
