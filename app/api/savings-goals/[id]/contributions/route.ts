import { NextRequest } from 'next/server'
import { z } from 'zod'
import { api, userId } from '@/lib/api'
import {
  atomic,
  positiveMoney,
  dateInput,
  decimal,
  ApiError,
} from '@/lib/finance'
import { lockGoal, allocations, presentGoal } from '@/lib/savings'
export async function POST(
  req: NextRequest,
  c: { params: Promise<{ id: string }> },
) {
  return api(async () => {
    const uid = await userId(),
      { id } = await c.params,
      data = z
        .object({
          amount: positiveMoney,
          date: dateInput,
          note: z.string().max(500).optional(),
          requestId: z.string().min(1).max(100),
        })
        .parse(await req.json())
    return atomic(async (tx) => {
      const row = await lockGoal(tx, id, uid)
      if (
        await tx.savingsContribution.findUnique({
          where: {
            goalId_requestId: { goalId: id, requestId: data.requestId },
          },
        })
      )
        return presentGoal(tx, id, uid)
      if (row.archivedAt) throw new ApiError(409, 'Goal is archived')
      const saved = row.contributions.reduce(
          (s, v) => s.add(v.amount),
          decimal(0),
        ),
        amount = decimal(data.amount)
      if (saved.add(amount).gt(row.target))
        throw new ApiError(400, 'Contribution exceeds remaining target')
      if (
        (await allocations(tx, row.accountId))
          .add(amount)
          .gt(row.account.balance)
      )
        throw new ApiError(409, 'Insufficient available savings funds')
      await tx.savingsContribution.create({
        data: { ...data, goalId: id, date: new Date(data.date) },
      })
      return presentGoal(tx, id, uid)
    })
  }, 201)
}
