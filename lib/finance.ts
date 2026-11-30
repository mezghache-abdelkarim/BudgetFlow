import { Prisma, TransactionType } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { db } from './db'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
export const moneyInput = z
  .union([z.string(), z.number()])
  .transform(String)
  .refine(
    (v) => /^-?\d{1,15}(\.\d{1,2})?$/.test(v),
    'Use a finite amount with at most two decimal places',
  )
export const positiveMoney = moneyInput.refine(
  (v) => /^-?\d{1,15}(\.\d{1,2})?$/.test(v) && new Prisma.Decimal(v).gt(0),
  'Amount must be positive',
)
export const currencyInput = z.enum(['CAD', 'EUR', 'USD', 'GBP', 'PKR'])
export const dateInput = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(v + 'T00:00:00Z')
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
  }, 'Invalid calendar date')
export const txInput = z.object({
  accountId: z.string().min(1),
  date: dateInput,
  description: z.string().trim().min(1).max(300),
  amount: positiveMoney,
  type: z.nativeEnum(TransactionType),
  categoryId: z.string().nullable().optional(),
  transferToId: z.string().nullable().optional(),
  receivedAmount: positiveMoney.optional(),
  notes: z.string().max(2000).nullable().optional(),
})
export type TxInput = z.infer<typeof txInput>
export type Store = Prisma.TransactionClient
export function decimal(v: Prisma.Decimal.Value) {
  return new Prisma.Decimal(v)
}
export function monthRange(month = new Date().toISOString().slice(0, 7)) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
    throw new ApiError(400, 'Invalid month')
  const start = new Date(`${month}-01T00:00:00Z`)
  const end = new Date(start)
  end.setUTCMonth(end.getUTCMonth() + 1)
  return { gte: start, lt: end }
}
export async function ownedAccount(tx: Store, id: string, userId: string) {
  const a = await tx.bankAccount.findFirst({ where: { id, userId } })
  if (!a) throw new ApiError(404, 'Account not found')
  return a
}
export async function ownedCategory(
  tx: Store,
  id: string | null | undefined,
  userId: string,
) {
  if (id && !(await tx.category.findFirst({ where: { id, userId } })))
    throw new ApiError(404, 'Category not found')
}
export async function lockAccounts(tx: Store, ids: string[]) {
  for (const id of [...new Set(ids)].sort())
    await tx.$queryRaw`SELECT id FROM "BankAccount" WHERE id = ${id} FOR UPDATE`
}
export async function createTransaction(
  tx: Store,
  userId: string,
  data: TxInput,
  extra: {
    id?: string
    createdAt?: Date
    updatedAt?: Date
    importKey?: string
    importedFrom?: string
    occurrenceKey?: string
  } = {},
) {
  await lockAccounts(tx, [
    data.accountId,
    ...(data.transferToId ? [data.transferToId] : []),
  ])
  const source = await ownedAccount(tx, data.accountId, userId)
  await ownedCategory(tx, data.categoryId, userId)
  const value = decimal(data.amount)
  if (data.type === 'TRANSFER') {
    if (!data.transferToId || data.transferToId === source.id)
      throw new ApiError(400, 'Choose a different destination account')
    const dest = await ownedAccount(tx, data.transferToId, userId)
    const received =
      source.currency === dest.currency
        ? value
        : data.receivedAmount
          ? decimal(data.receivedAmount)
          : null
    if (!received)
      throw new ApiError(
        400,
        'Received amount is required for a cross-currency transfer',
      )
    if (
      source.currency === dest.currency &&
      data.receivedAmount &&
      !decimal(data.receivedAmount).eq(value)
    )
      throw new ApiError(400, 'Same-currency transfer amounts must match')
    const transferId = extra.id ? `transfer:${extra.id}` : randomUUID()
    const out = await tx.transaction.create({
      data: {
        accountId: source.id,
        date: new Date(data.date),
        description: data.description,
        amount: value.neg(),
        type: 'TRANSFER',
        transferToId: dest.id,
        transferId,
        transferLeg: 'OUT',
        notes: data.notes,
        ...extra,
      },
    })
    await tx.transaction.create({
      data: {
        ...(extra.id
          ? {
              id: extra.id + '-in',
              createdAt: extra.createdAt,
              updatedAt: extra.updatedAt,
            }
          : {}),
        accountId: dest.id,
        date: new Date(data.date),
        description: data.description,
        amount: received,
        type: 'TRANSFER',
        transferToId: source.id,
        transferId,
        transferLeg: 'IN',
        notes: data.notes,
      },
    })
    await tx.bankAccount.update({
      where: { id: source.id },
      data: { balance: { decrement: value } },
    })
    await tx.bankAccount.update({
      where: { id: dest.id },
      data: { balance: { increment: received } },
    })
    return out
  }
  if (data.transferToId)
    throw new ApiError(400, 'Destination is only valid for transfers')
  const amount = data.type === 'EXPENSE' ? value.neg() : value
  const row = await tx.transaction.create({
    data: {
      accountId: source.id,
      categoryId: data.categoryId || null,
      date: new Date(data.date),
      description: data.description,
      amount,
      type: data.type,
      notes: data.notes,
      ...extra,
    },
  })
  await tx.bankAccount.update({
    where: { id: source.id },
    data: { balance: { increment: amount } },
  })
  return row
}
export async function reverseTransaction(
  tx: Store,
  userId: string,
  id: string,
) {
  const original = await tx.transaction.findFirst({
    where: { id, account: { userId } },
  })
  if (!original) throw new ApiError(404, 'Transaction not found')
  const rows = original.transferId
    ? await tx.transaction.findMany({
        where: { transferId: original.transferId, account: { userId } },
      })
    : [original]
  await lockAccounts(
    tx,
    rows.map((r) => r.accountId),
  )
  // Re-read after locking so competing edit/delete requests cannot reverse twice.
  const current = await tx.transaction.findMany({
    where: { id: { in: rows.map((r) => r.id) } },
  })
  if (current.length !== rows.length)
    throw new ApiError(409, 'Transaction changed; refresh and retry')
  for (const row of current)
    await tx.bankAccount.update({
      where: { id: row.accountId },
      data: { balance: { decrement: row.amount } },
    })
  await tx.transaction.deleteMany({
    where: { id: { in: current.map((r) => r.id) } },
  })
  return original
}
export async function atomic<T>(work: (tx: Store) => Promise<T>) {
  return db.$transaction(work, { maxWait: 10000, timeout: 30000 })
}
