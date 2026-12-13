import { z } from 'zod'

export const familyProfileSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter.').max(150, 'Nama maksimal 150 karakter.'),
  description: z.string().trim().max(2000, 'Deskripsi maksimal 2.000 karakter.'),
  visibility: z.enum(['PRIVATE', 'INVITE_ONLY', 'PUBLIC'])
})
