import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError } from 'better-auth/api'
import { hashPassword, verifyPassword } from 'better-auth/crypto'
import { compare, truncates } from 'bcryptjs'
import { eq } from 'drizzle-orm'
import { user } from '../database/schema'
import { db } from './db'
import { assignDefaultUserRole } from './defaultUserRole'
import type { H3Event } from 'h3'
import { getAuthConfig } from './authConfig'
import { sendAuthEmail } from './authEmail'

export function getAuth(event: H3Event): ReturnType<typeof createAuth> {
  return event.context.familyAuth ??= createAuth(event)
}

function createAuth(event: H3Event) {
  const config = getAuthConfig(event)
  const canSendEmail = config.email.mode !== 'unavailable'
  return betterAuth({
    secret: config.secret,
    baseURL: config.origin,
    trustedOrigins: [
      config.origin,
      'http://localhost:3000',
      'http://localhost:3001',
      'http://127.0.0.1:3000',
      'http://127.0.0.1:3001',
      ...config.trustedOrigins
    ],
    database: drizzleAdapter(db, {
      provider: 'pg',
      transaction: true
    }),
    advanced: {
      backgroundTasks: { handler: task => event.waitUntil(task) }
    },
    socialProviders: config.googleClientId && config.googleClientSecret
      ? {
          google: {
            clientId: config.googleClientId,
            clientSecret: config.googleClientSecret,
            disableSignUp: true
          }
        }
      : undefined,
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      password: {
        hash: hashPassword,
        async verify({ hash, password }) {
          if (/^\$2[aby]\$/.test(hash)) {
            return !truncates(password) && compare(password, hash)
          }

          return verifyPassword({ hash, password })
        }
      }
    },
    user: {
      changeEmail: {
        enabled: canSendEmail,
        sendChangeEmailConfirmation: ({ user, newEmail, url }) => sendAuthEmail(config.email, {
          to: user.email,
          subject: 'Setujui perubahan email Family Tree',
          text: `Anda meminta penggantian email akun Family Tree ke ${newEmail}. Buka tautan berikut untuk menyetujui perubahan, lalu periksa kotak masuk alamat baru.\n\n${url}\n\nAbaikan pesan ini jika Anda tidak meminta perubahan.`
        })
      }
    },
    emailVerification: canSendEmail ? {
      sendOnSignUp: true,
      sendVerificationEmail: ({ user, url }) => sendAuthEmail(config.email, {
        to: user.email,
        subject: 'Verifikasi email Family Tree',
        text: `Buka tautan berikut untuk memverifikasi alamat email akun Family Tree Anda.\n\n${url}\n\nAbaikan pesan ini jika Anda tidak meminta verifikasi.`
      })
    } : undefined,
    databaseHooks: {
      user: {
        create: {
          after: user => assignDefaultUserRole(db, user.id)
        }
      },
      session: {
        create: {
          async before(session) {
            const [accountUser] = await db.select({ status: user.status })
              .from(user)
              .where(eq(user.id, session.userId))
              .limit(1)

            if (accountUser?.status === 'DELETED') {
              throw new APIError('FORBIDDEN', { message: 'Akun pengguna sudah dihapus.' })
            }
          }
        }
      }
    }
  })
}
