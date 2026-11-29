import { z } from 'zod'
import {
  Store,
  ApiError,
  positiveMoney,
  dateInput,
  decimal,
  ownedAccount,
  lockAccounts,
} from './finance'
export const goalInput = z.object({
  name: z.string().trim().min(1).max(100),
  accountId: z.string(),
  target: positiveMoney,
  deadline: dateInput.nullable().optional(),
})
export async function goal(tx: Store, id: string, uid: string) {
  const row = await tx.savingsGoal.findFirst({
    where: { id, userId: uid },
    include: {
      account: {
        select: { id: true, name: true, currency: true, balance: true },
      },
      contributions: { orderBy: [{ date: 'desc' }, { id: 'asc' }] },
    },
  })
  if (!row) throw new ApiError(404, 'Goal not found')
  return row
}
export async function allocations(tx: Store, accountId: string) {
  const total = await tx.savingsContribution.aggregate({
    where: { goal: { accountId, archivedAt: null } },
    _sum: { amount: true },
  })
  return total._sum.amount ?? decimal(0)
}
export async function presentGoal(tx: Store, id: string, uid: string) {
  const row = await goal(tx, id, uid),
    saved = row.contributions.reduce((s, c) => s.add(c.amount), decimal(0)),
    allocated = await allocations(tx, row.accountId)
  return {
    ...row,
    saved: saved.toFixed(2),
    remaining: row.target.sub(saved).toFixed(2),
    percent: Math.min(100, saved.div(row.target).mul(100).toNumber()),
    status: row.archivedAt
      ? 'ARCHIVED'
      : saved.gte(row.target)
        ? 'COMPLETED'
        : 'ACTIVE',
    available: row.account.balance.sub(allocated).toFixed(2),
    shortfall: decimal(0)
      .sub(row.account.balance.sub(allocated))
      .clamp(0, '99999999999999999')
      .toFixed(2),
  }
}
export async function lockGoal(tx: Store, id: string, uid: string) {
  const row = await goal(tx, id, uid)
  await lockAccounts(tx, [row.accountId])
  return goal(tx, id, uid)
}
export async function requireSavings(tx: Store, id: string, uid: string) {
  const account = await ownedAccount(tx, id, uid)
  if (account.type !== 'SAVINGS')
    throw new ApiError(400, 'Choose a savings account')
  return account
}
