import { NextRequest } from 'next/server'
import { z } from 'zod'
import { addDays, addWeeks, addMonths, addYears } from 'date-fns'
import { api, userId } from '@/lib/api'
import {
  atomic,
  ApiError,
  ownedCategory,
  createTransaction,
} from '@/lib/finance'
import { recurringInput } from '@/lib/recurring-input'
type Context = { params: Promise<{ id: string }> }
export async function PATCH(req: NextRequest, c: Context) {
  return api(async () => {
    const uid = await userId(),
      { id } = await c.params,
      data = recurringInput
        .partial()
        .omit({ accountId: true })
        .extend({
          applyNow: z.boolean().optional(),
          occurrenceDate: z.string().optional(),
        })
        .parse(await req.json())
    return atomic(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "RecurringTransaction" WHERE id = ${id} FOR UPDATE`
      const rec = await tx.recurringTransaction.findFirst({
        where: { id, userId: uid },
      })
      if (!rec) throw new ApiError(404, 'Recurring transaction not found')
      await ownedCategory(tx, data.categoryId, uid)
      if (data.applyNow) {
        if (!rec.active)
          throw new ApiError(409, 'Recurring transaction is paused')
        if (!data.occurrenceDate)
          throw new ApiError(400, 'Occurrence date required')
        if (rec.nextDate.toISOString().slice(0, 10) !== data.occurrenceDate)
          throw new ApiError(409, 'Occurrence already logged or rescheduled')
        const next = (
          {
            daily: addDays,
            weekly: addWeeks,
            monthly: addMonths,
            yearly: addYears,
          }[rec.frequency] || addMonths
        )(rec.nextDate, 1)
        await createTransaction(
          tx,
          uid,
          {
            accountId: rec.accountId,
            categoryId: rec.categoryId,
            amount: rec.amount.toFixed(2),
            date: new Date().toISOString().slice(0, 10),
            description: rec.description,
            type: rec.type,
          },
          { occurrenceKey: `${rec.id}:${rec.nextDate.toISOString()}` },
        )
        await tx.recurringTransaction.update({
          where: { id },
          data: { nextDate: next },
        })
        return { success: true, nextDate: next }
      }
      const { applyNow, occurrenceDate, ...rest } = data
      return tx.recurringTransaction.update({
        where: { id },
        data: {
          ...rest,
          nextDate: rest.nextDate ? new Date(rest.nextDate) : undefined,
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
      const r = await tx.recurringTransaction.findFirst({
        where: { id, userId: uid },
      })
      if (!r) throw new ApiError(404, 'Recurring transaction not found')
      await tx.recurringTransaction.delete({ where: { id } })
      return { success: true }
    })
  })
}
