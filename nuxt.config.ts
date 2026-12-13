import { fileURLToPath } from 'node:url'

const nodeImageProcessor = fileURLToPath(new URL('./server/media/compress-node.ts', import.meta.url))
const workerImageProcessor = fileURLToPath(new URL('./server/media/compress-cloudflare.ts', import.meta.url))
const workerDatabaseCleanup = fileURLToPath(new URL('./server/runtime/close-worker-database.ts', import.meta.url))

export default defineNuxtConfig({
  compatibilityDate: '2026-06-27',
  devtools: {
    enabled: process.env.NODE_ENV !== 'production' && process.env.NUXT_DEVTOOLS !== 'false'
  },
  future: {
    compatibilityVersion: 4
  },
  modules: ['@nuxt/ui'],
  css: ['~/assets/css/main.css'],
  alias: {
    '#image-processor': nodeImageProcessor
  },
  nitro: {
    // Nitro's timing plugin generates a broken import for nested Vue entries.
    timing: false,
    cloudflare: {
      deployConfig: true,
      nodeCompat: true,
      wrangler: {
        keep_vars: true,
        images: { binding: 'IMAGES' },
        r2_buckets: [
          { binding: 'FAMILY_MEDIA', bucket_name: process.env.FAMILY_MEDIA_BUCKET || 'family-tree-media' }
        ]
      }
    },
    modules: [
      (nitro) => {
        if (nitro.options.preset.startsWith('cloudflare')) {
          nitro.options.alias['#image-processor'] = workerImageProcessor
          // Rollup resolves the optional libpq import even when pg uses its JavaScript driver.
          nitro.options.alias['pg-native'] = '#pg-native-unavailable'
          nitro.options.virtual['#pg-native-unavailable'] = 'export default function () { throw new Error("pg-native is unavailable on Cloudflare Workers") }'
          nitro.options.experimental.asyncContext = true
          nitro.options.plugins.push(workerDatabaseCleanup)
        }
      }
    ],
    rollupConfig: {
      watch: {
        exclude: ['node_modules/**']
      }
    }
  },
  runtimeConfig: {
    databaseUrl: process.env.DATABASE_URL,
    betterAuthSecret: process.env.BETTER_AUTH_SECRET,
    betterAuthTrustedOrigins: process.env.BETTER_AUTH_TRUSTED_ORIGINS || '',
    // Configure mail credentials at runtime so they stay out of the build.
    resendApiKey: '',
    authEmailFrom: '',
    googleClientId: process.env.GOOGLE_CLIENT_ID,
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET,
    public: {
      betterAuthUrl: process.env.BETTER_AUTH_URL || 'http://localhost:3000'
    }
  },
  typescript: {
    typeCheck: process.env.NODE_ENV === 'production'
  }
})
