import { NextRequest } from 'next/server'
import { api, userId } from '@/lib/api'
import { atomic, ApiError } from '@/lib/finance'
import { lockGoal, presentGoal } from '@/lib/savings'
export async function DELETE(
  _r: NextRequest,
  c: { params: Promise<{ id: string; contributionId: string }> },
) {
  return api(async () => {
    const uid = await userId(),
      { id, contributionId } = await c.params
    return atomic(async (tx) => {
      await lockGoal(tx, id, uid)
      const row = await tx.savingsContribution.findFirst({
        where: { id: contributionId, goalId: id },
      })
      if (!row) throw new ApiError(404, 'Contribution not found')
      await tx.savingsContribution.delete({ where: { id: contributionId } })
      return presentGoal(tx, id, uid)
    })
  })
}
