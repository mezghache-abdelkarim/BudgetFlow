import { NextRequest } from 'next/server'
import { api, userId } from '@/lib/api'
import {
  atomic,
  ApiError,
  createTransaction,
  reverseTransaction,
  txInput,
  decimal,
  ownedAccount,
  lockAccounts,
  ownedCategory,
} from '@/lib/finance'
import { db } from '@/lib/db'
type Context = { params: Promise<{ id: string }> }
export async function DELETE(_req: NextRequest, c: Context) {
  return api(async () => {
    const uid = await userId(),
      { id } = await c.params
    await atomic((tx) => reverseTransaction(tx, uid, id))
    return { success: true }
  })
}
export async function PUT(req: NextRequest, c: Context) {
  return api(async () => {
    const uid = await userId(),
      { id } = await c.params,
      body = await req.json()
    return atomic(async (tx) => {
      let old = await tx.transaction.findFirst({
        where: { id, account: { userId: uid } },
      })
      if (!old) throw new ApiError(404, 'Transaction not found')
      const pair = old.transferId
        ? await tx.transaction.findMany({
            where: { transferId: old.transferId },
          })
        : []
      await lockAccounts(tx, [old.accountId, ...pair.map((p) => p.accountId)])
      old = await tx.transaction.findFirst({
        where: { id, account: { userId: uid } },
      })
      if (!old) throw new ApiError(409, 'Transaction changed')
      const data = txInput.parse({
        accountId: old.accountId,
        date: old.date.toISOString().slice(0, 10),
        description: old.description,
        amount: old.amount.abs().toFixed(2),
        type: old.type,
        categoryId: old.categoryId,
        notes: old.notes,
        ...body,
      })
      if (data.accountId !== old.accountId)
        throw new ApiError(400, 'Account cannot be changed')
      if (
        data.transferToId !== undefined &&
        data.transferToId !== old.transferToId
      )
        throw new ApiError(
          400,
          'Delete and recreate to change transfer accounts',
        )
      if ((old.type === 'TRANSFER') !== (data.type === 'TRANSFER'))
        throw new ApiError(400, 'Delete and recreate to change transfer type')
      await ownedCategory(tx, data.categoryId, uid)
      if (old.transferId) {
        const source = pair.find((p) => p.transferLeg === 'OUT')!,
          dest = pair.find((p) => p.transferLeg === 'IN')!
        if (old.transferLeg === 'IN')
          throw new ApiError(400, 'Edit the source side of this transfer')
        await reverseTransaction(tx, uid, id)
        const sourceAccount = await ownedAccount(tx, source.accountId, uid),
          destinationAccount = await ownedAccount(tx, dest.accountId, uid)
        return createTransaction(tx, uid, {
          ...data,
          transferToId: dest.accountId,
          receivedAmount:
            body.receivedAmount ??
            (sourceAccount.currency !== destinationAccount.currency
              ? dest.amount.toFixed(2)
              : undefined),
        })
      }
      if (old.type === 'TRANSFER')
        throw new ApiError(
          400,
          'Unpaired imported transfers can be deleted and reimported',
        )
      const amount =
        data.type === 'EXPENSE'
          ? decimal(data.amount).neg()
          : decimal(data.amount)
      await tx.bankAccount.update({
        where: { id: old.accountId },
        data: { balance: { increment: amount.sub(old.amount) } },
      })
      return tx.transaction.update({
        where: { id },
        data: {
          date: new Date(data.date),
          description: data.description,
          amount,
          type: data.type,
          categoryId: data.categoryId,
          notes: data.notes,
        },
      })
    })
  })
}
