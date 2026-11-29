import { NextRequest } from 'next/server'
import { z } from 'zod'
import { api, userId } from '@/lib/api'
import { db } from '@/lib/db'
import {
  positiveMoney,
  currencyInput,
  monthRange,
  ownedCategory,
  decimal,
  atomic,
} from '@/lib/finance'
const monthInput = z.string().regex(/^(template|\d{4}-(0[1-9]|1[0-2]))$/)
export async function GET(req: NextRequest) {
  return api(async () => {
    const uid = await userId(),
      month =
        req.nextUrl.searchParams.get('month') ||
        new Date().toISOString().slice(0, 7),
      range = monthRange(month)
    const currency = req.nextUrl.searchParams.get('currency')
    if (currency) currencyInput.parse(currency)
    const templates = await db.budget.findMany({
      where: { userId: uid, month: 'template' },
    })
    await db.budget.createMany({
      data: templates.map((t) => ({
        userId: uid,
        categoryId: t.categoryId,
        amount: t.amount,
        currency: t.currency,
        month,
      })),
      skipDuplicates: true,
    })
    const budgets = await db.budget.findMany({
      where: { userId: uid, month, ...(currency ? { currency } : {}) },
      include: { category: true },
    })
    const result = await Promise.all(
      budgets.map(async (b) => {
        const sum = await db.transaction.aggregate({
          where: {
            account: { userId: uid, currency: b.currency },
            categoryId: b.categoryId,
            date: range,
            type: 'EXPENSE',
          },
          _sum: { amount: true },
        })
        const spent = (sum._sum.amount ?? decimal(0)).abs()
        return {
          ...b,
          spent: spent.toFixed(2),
          remaining: b.amount.sub(spent).toFixed(2),
          percentUsed: spent.div(b.amount).mul(100).round().toNumber(),
        }
      }),
    )
    return {
      budgets: result,
      categories: await db.category.findMany({ where: { userId: uid } }),
      month,
    }
  })
}
export async function POST(req: NextRequest) {
  return api(async () => {
    const uid = await userId(),
      data = z
        .object({
          categoryId: z.string(),
          amount: positiveMoney,
          currency: currencyInput.default('CAD'),
          month: monthInput.default(new Date().toISOString().slice(0, 7)),
        })
        .parse(await req.json())
    return atomic(async (tx) => {
      await ownedCategory(tx, data.categoryId, uid)
      return tx.budget.upsert({
        where: {
          userId_categoryId_currency_month: {
            userId: uid,
            categoryId: data.categoryId,
            currency: data.currency,
            month: data.month,
          },
        },
        update: { amount: data.amount },
        create: { ...data, userId: uid },
        include: { category: true },
      })
    })
  }, 201)
}
export async function DELETE(req: NextRequest) {
  return api(async () => {
    const uid = await userId(),
      p = req.nextUrl.searchParams,
      categoryId = z.string().min(1).parse(p.get('categoryId')),
      month = monthInput.parse(
        p.get('month') || new Date().toISOString().slice(0, 7),
      ),
      currency = currencyInput.parse(p.get('currency') || 'CAD')
    await db.budget.deleteMany({
      where: {
        userId: uid,
        categoryId,
        month: {
          in: month === 'template' ? ['template'] : [month, 'template'],
        },
        currency,
      },
    })
    return { success: true }
  })
}
