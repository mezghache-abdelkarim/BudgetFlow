import { NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { db } from '@/lib/db'
import { api } from '@/lib/api'
import { ApiError } from '@/lib/finance'
import { DEFAULT_CATEGORIES } from '@/lib/categorizer'
import { allowAuth } from '@/lib/throttle'
export async function POST(req: NextRequest) {
  return api(async () => {
    const data = z
      .object({
        name: z.string().trim().min(1).max(100),
        email: z
          .string()
          .trim()
          .email()
          .transform((v) => v.toLowerCase()),
        password: z.string().min(8).max(72),
      })
      .parse(await req.json())
    if (!(await allowAuth(`register:${data.email}`)))
      throw new ApiError(429, 'Too many attempts; try again later')
    const password = await bcrypt.hash(data.password, 12)
    const user = await db.user.create({
      data: {
        name: data.name,
        email: data.email,
        password,
        categories: {
          create: DEFAULT_CATEGORIES.map((c) => ({
            name: c.name,
            color: c.color,
            icon: c.icon,
            isDefault: true,
          })),
        },
        preference: { create: { baseCurrency: 'CAD' } },
      },
    })
    return { success: true, userId: user.id }
  }, 201)
}
