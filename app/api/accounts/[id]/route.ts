import { NextRequest } from 'next/server'
import { api, userId } from '@/lib/api'
import {
  atomic,
  ownedAccount,
  lockAccounts,
  ApiError,
  decimal,
} from '@/lib/finance'
import { accountSchema } from '@/lib/account-input'
import { db } from '@/lib/db'
type Context = { params: Promise<{ id: string }> }
export async function GET(_r: NextRequest, c: Context) {
  return api(async () => {
    const uid = await userId(),
      { id } = await c.params
    const a = await db.bankAccount.findFirst({
      where: { id, userId: uid },
      include: {
        transactions: {
          orderBy: { date: 'desc' },
          include: {
            category: true,
            transferTo: { select: { id: true, name: true } },
          },
        },
        statements: { orderBy: { createdAt: 'desc' } },
      },
    })
    if (!a) throw new ApiError(404, 'Account not found')
    return a
  })
}
export async function PUT(r: NextRequest, c: Context) {
  return api(async () => {
    const uid = await userId(),
      { id } = await c.params,
      data = accountSchema.partial().parse(await r.json())
    return atomic(async (tx) => {
      await lockAccounts(tx, [id])
      const old = await ownedAccount(tx, id, uid)
      const count = await tx.transaction.count({ where: { accountId: id } })
      const goals = await tx.savingsGoal.count({ where: { accountId: id } })
      if (data.currency && data.currency !== old.currency && (count || goals))
        throw new ApiError(409, 'Cannot change currency with history or goals')
      if (data.type && data.type !== 'SAVINGS' && goals)
        throw new ApiError(409, 'Savings goals require a savings account')
      return tx.bankAccount.update({
        where: { id },
        data: {
          ...data,
          ...(data.balance !== undefined
            ? {
                openingBalance: old.openingBalance.add(
                  decimal(data.balance).sub(old.balance),
                ),
              }
            : {}),
        },
      })
    })
  })
}
export async function DELETE(_r: NextRequest, c: Context) {
  return api(async () => {
    const uid = await userId(),
      { id } = await c.params
    return atomic(async (tx) => {
      await lockAccounts(tx, [id])
      await ownedAccount(tx, id, uid)
      if (
        (await tx.transaction.count({
          where: {
            OR: [
              { accountId: id, transferId: { not: null } },
              { transferToId: id },
            ],
          },
        })) ||
        (await tx.savingsGoal.count({ where: { accountId: id } }))
      )
        throw new ApiError(
          409,
          'Remove linked transfers and goals before deleting this account',
        )
      await tx.bankAccount.delete({ where: { id } })
      return { success: true }
    })
  })
}
