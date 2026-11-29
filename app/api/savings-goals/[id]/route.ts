import { NextRequest } from 'next/server'
import { api, userId } from '@/lib/api'
import { atomic, ApiError, decimal, lockAccounts } from '@/lib/finance'
import {
  goalInput,
  lockGoal,
  requireSavings,
  presentGoal,
  allocations,
} from '@/lib/savings'
import { z } from 'zod'
type Context = { params: Promise<{ id: string }> }
export async function PATCH(req: NextRequest, c: Context) {
  return api(async () => {
    const uid = await userId(),
      { id } = await c.params,
      data = goalInput
        .partial()
        .extend({ archived: z.boolean().optional() })
        .parse(await req.json())
    return atomic(async (tx) => {
      const row = await lockGoal(tx, id, uid),
        saved = row.contributions.reduce((s, v) => s.add(v.amount), decimal(0))
      if (data.target && decimal(data.target).lt(saved))
        throw new ApiError(400, 'Target cannot be lower than contributions')
      if (data.accountId && data.accountId !== row.accountId) {
        if (row.contributions.length)
          throw new ApiError(409, 'Account cannot change after contributions')
        await lockAccounts(tx, [data.accountId])
        await requireSavings(tx, data.accountId, uid)
      }
      if (data.archived === false && row.archivedAt) {
        const a = await requireSavings(tx, row.accountId, uid)
        if ((await allocations(tx, row.accountId)).add(saved).gt(a.balance))
          throw new ApiError(
            409,
            'Insufficient available funds to restore allocations',
          )
      }
      const { archived, ...fields } = data
      await tx.savingsGoal.update({
        where: { id },
        data: {
          ...fields,
          deadline:
            data.deadline === undefined
              ? undefined
              : data.deadline
                ? new Date(data.deadline)
                : null,
          archivedAt:
            archived === undefined ? undefined : archived ? new Date() : null,
        },
      })
      return presentGoal(tx, id, uid)
    })
  })
}
export async function DELETE(_r: NextRequest, c: Context) {
  return api(async () => {
    const uid = await userId(),
      { id } = await c.params
    return atomic(async (tx) => {
      const row = await lockGoal(tx, id, uid)
      if (row.contributions.length)
        throw new ApiError(409, 'Archive goals with contributions')
      await tx.savingsGoal.delete({ where: { id } })
      return { success: true }
    })
  })
}
