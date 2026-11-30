import { NextRequest } from 'next/server'
import { api, userId } from '@/lib/api'
import { db } from '@/lib/db'
import { monthRange, currencyInput, decimal } from '@/lib/finance'
export async function GET(req: NextRequest) {
  return api(async () => {
    const uid = await userId(),
      p = req.nextUrl.searchParams,
      pref = await db.userPreference.findUnique({ where: { userId: uid } }),
      currency = currencyInput.parse(
        p.get('currency') || pref?.baseCurrency || 'CAD',
      )
    const accounts = await db.bankAccount.findMany({
      where: { userId: uid },
      select: {
        id: true,
        name: true,
        balance: true,
        currency: true,
        color: true,
        bankName: true,
      },
      orderBy: { createdAt: 'asc' },
    })
    const ids = p.has('accountIds')
        ? p.get('accountIds')!.split(',').filter(Boolean)
        : accounts.map((a) => a.id),
      account = { userId: uid, id: { in: ids } }
    const now = new Date(),
      month = now.toISOString().slice(0, 7)
    const txs = await db.transaction.findMany({
      where: { account, date: monthRange(month) },
      include: { account: { select: { currency: true } }, category: true },
    })
    const incomes: Record<string, string> = {},
      expenses: Record<string, string> = {},
      cats: Record<
        string,
        {
          name: string
          color: string
          icon: string
          total: number
          count: number
        }
      > = {}
    for (const t of txs) {
      const c = t.account.currency
      if (t.type === 'INCOME')
        incomes[c] = t.amount.add(incomes[c] || 0).toFixed(2)
      if (t.type === 'EXPENSE') {
        expenses[c] = t.amount
          .abs()
          .add(expenses[c] || 0)
          .toFixed(2)
        if (c === currency) {
          const key = t.categoryId || 'none'
          cats[key] ??= {
            name: t.category?.name || 'Uncategorized',
            color: t.category?.color || '#64748b',
            icon: t.category?.icon || '📦',
            total: 0,
            count: 0,
          }
          cats[key].total = decimal(cats[key].total)
            .add(t.amount.abs())
            .toNumber()
          cats[key].count++
        }
      }
    }
    const monthlyData = await Promise.all(
      Array.from({ length: 6 }, async (_, i) => {
        const d = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1),
          ),
          m = d.toISOString().slice(0, 7),
          rows = await db.transaction.groupBy({
            by: ['type'],
            where: { account: { ...account, currency }, date: monthRange(m) },
            _sum: { amount: true },
          })
        return {
          month: d.toLocaleString('en', { month: 'short', timeZone: 'UTC' }),
          income:
            rows.find((r) => r.type === 'INCOME')?._sum.amount?.toNumber() || 0,
          expenses:
            rows
              .find((r) => r.type === 'EXPENSE')
              ?._sum.amount?.abs()
              .toNumber() || 0,
        }
      }),
    )
    const recentTransactions = await db.transaction.findMany({
      where: { account },
      include: {
        category: true,
        account: {
          select: { id: true, name: true, currency: true, color: true },
        },
      },
      orderBy: { date: 'desc' },
      take: 10,
    })
    return {
      accounts,
      currency,
      monthlyIncomeByCurrency: incomes,
      monthlyExpensesByCurrency: expenses,
      monthlyData,
      categoryBreakdown: Object.values(cats)
        .sort((a, b) => b.total - a.total)
        .slice(0, 8),
      recentTransactions,
    }
  })
}
