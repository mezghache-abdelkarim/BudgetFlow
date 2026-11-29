import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { api, userId } from '@/lib/api'
import { atomic, createTransaction, txInput } from '@/lib/finance'
import { transactionWhere } from '@/lib/transaction-query'
import { autoDetectCategory } from '@/lib/categorizer'
import { z } from 'zod'
export async function GET(req: NextRequest) {
  return api(async () => {
    const uid = await userId(),
      p = req.nextUrl.searchParams
    const where = transactionWhere(uid, p)
    const limit = z.coerce
      .number()
      .int()
      .min(1)
      .max(200)
      .parse(p.get('limit') || 100)
    const offset = z.coerce
      .number()
      .int()
      .min(0)
      .parse(p.get('offset') || 0)
    const [transactions, total, groups] = await Promise.all([
      db.transaction.findMany({
        where,
        include: {
          category: true,
          account: {
            select: { id: true, name: true, currency: true, color: true },
          },
          transferTo: { select: { id: true, name: true } },
        },
        orderBy: [{ date: 'desc' }, { id: 'asc' }],
        take: limit,
        skip: offset,
      }),
      db.transaction.count({ where }),
      db.transaction.findMany({
        where,
        select: {
          amount: true,
          type: true,
          account: { select: { currency: true } },
        },
      }),
    ])
    const totals: Record<string, { income: string; expenses: string }> = {}
    for (const row of groups) {
      const c = row.account.currency
      totals[c] ??= { income: '0.00', expenses: '0.00' }
      if (row.type === 'INCOME')
        totals[c].income = row.amount.add(totals[c].income).toFixed(2)
      if (row.type === 'EXPENSE')
        totals[c].expenses = row.amount.abs().add(totals[c].expenses).toFixed(2)
    }
    return { transactions, total, totals }
  })
}
export async function POST(req: NextRequest) {
  return api(async () => {
    const uid = await userId(),
      data = txInput.parse(await req.json())
    if (!data.categoryId && data.type !== 'TRANSFER')
      data.categoryId = (
        await db.category.findFirst({
          where: { userId: uid, name: autoDetectCategory(data.description) },
        })
      )?.id
    return atomic((tx) => createTransaction(tx, uid, data))
  }, 201)
}
