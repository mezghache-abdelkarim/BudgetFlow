import { NextRequest } from 'next/server'
import { api, userId } from '@/lib/api'
import { db } from '@/lib/db'
import { atomic, lockAccounts } from '@/lib/finance'
import { goalInput, requireSavings, presentGoal } from '@/lib/savings'
export async function GET() {
  return api(async () => {
    const uid = await userId()
    const rows = await db.savingsGoal.findMany({
      where: { userId: uid },
      orderBy: { createdAt: 'asc' },
    })
    return Promise.all(rows.map((r) => presentGoal(db, r.id, uid)))
  })
}
export async function POST(req: NextRequest) {
  return api(async () => {
    const uid = await userId(),
      data = goalInput.parse(await req.json())
    return atomic(async (tx) => {
      await lockAccounts(tx, [data.accountId])
      await requireSavings(tx, data.accountId, uid)
      const row = await tx.savingsGoal.create({
        data: {
          ...data,
          deadline: data.deadline ? new Date(data.deadline) : null,
          userId: uid,
        },
      })
      return presentGoal(tx, row.id, uid)
    })
  }, 201)
}
