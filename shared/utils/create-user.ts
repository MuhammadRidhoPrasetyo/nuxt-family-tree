import { z } from 'zod'

export const createUserSchema = z.object({
  name: z.string().trim()
    .min(1, 'Nama wajib diisi.')
    .max(150, 'Nama maksimal 150 karakter.'),
  email: z.string().trim().toLowerCase()
    .max(255, 'Email maksimal 255 karakter.')
    .pipe(z.email('Masukkan alamat email yang valid.')),
  password: z.string()
    .min(8, 'Kata sandi minimal 8 karakter.')
    .max(128, 'Kata sandi maksimal 128 karakter.')
})

export const updateUserSchema = createUserSchema.pick({ name: true, email: true })
