import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { api, userId } from '@/lib/api'
import { transactionWhere } from '@/lib/transaction-query'
export async function GET(req: NextRequest) {
  let response: Response | undefined
  const error = await api(async () => {
    const uid = await userId(),
      rows = await db.transaction.findMany({
        where: transactionWhere(uid, req.nextUrl.searchParams),
        include: { category: true, account: true },
        orderBy: { date: 'desc' },
      })
    const cell = (v: unknown) => {
      let s = String(v ?? '')
      if (/^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s
      return '"' + s.replace(/"/g, '""') + '"'
    }
    const csv = [
      [
        'Date',
        'Description',
        'Amount',
        'Currency',
        'Type',
        'Category',
        'Account',
        'Bank',
        'Notes',
      ].join(','),
      ...rows.map((t) =>
        [
          t.date.toISOString().slice(0, 10),
          cell(t.description),
          t.amount.toFixed(2),
          t.account.currency,
          t.type,
          cell(t.category?.name || 'Uncategorized'),
          cell(t.account.name),
          cell(t.account.bankName),
          cell(t.notes),
        ].join(','),
      ),
    ].join('\r\n')
    response = new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="budgetflow-export-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    })
    return { success: true }
  })
  return response || error
}
