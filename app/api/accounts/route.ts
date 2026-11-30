import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { api, userId } from '@/lib/api'
import { z } from 'zod'
import { moneyInput, currencyInput } from '@/lib/finance'
import { accountSchema } from '@/lib/account-input'
export async function GET() {
  return api(async () =>
    db.bankAccount.findMany({
      where: { userId: await userId() },
      include: {
        _count: { select: { transactions: true } },
        transactions: {
          orderBy: { date: 'desc' },
          take: 5,
          include: { category: true },
        },
        bankConnection: { select: { lastSyncedAt: true } },
      },
      orderBy: { createdAt: 'asc' },
    }),
  )
}
export async function POST(req: NextRequest) {
  return api(async () => {
    const uid = await userId(),
      data = accountSchema.parse(await req.json())
    return db.bankAccount.create({
      data: { ...data, userId: uid, openingBalance: data.balance },
    })
  }, 201)
}
