import { NextRequest } from 'next/server'
import { z } from 'zod'
import { api, userId } from '@/lib/api'
import { db } from '@/lib/db'
import {
  positiveMoney,
  dateInput,
  atomic,
  ownedAccount,
  ownedCategory,
} from '@/lib/finance'
import { recurringInput } from '@/lib/recurring-input'
export async function GET() {
  return api(async () =>
    db.recurringTransaction.findMany({
      where: { userId: await userId() },
      include: {
        account: {
          select: { id: true, name: true, currency: true, color: true },
        },
        category: true,
      },
      orderBy: { nextDate: 'asc' },
    }),
  )
}
export async function POST(req: NextRequest) {
  return api(async () => {
    const uid = await userId(),
      data = recurringInput.parse(await req.json())
    return atomic(async (tx) => {
      await ownedAccount(tx, data.accountId, uid)
      await ownedCategory(tx, data.categoryId, uid)
      return tx.recurringTransaction.create({
        data: { ...data, nextDate: new Date(data.nextDate), userId: uid },
      })
    })
  }, 201)
}
