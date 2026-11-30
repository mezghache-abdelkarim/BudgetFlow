import { NextRequest } from 'next/server'
import { createHash } from 'node:crypto'
import { api, userId } from '@/lib/api'
import { db } from '@/lib/db'
import {
  atomic,
  ownedAccount,
  lockAccounts,
  decimal,
  ApiError,
} from '@/lib/finance'
import { parsePDFBuffer } from '@/lib/pdf-parser'
export const maxDuration = 60
export async function POST(req: NextRequest) {
  return api(async () => {
    const uid = await userId()
    if (Number(req.headers.get('content-length') || 0) > 21 * 1024 * 1024)
      throw new ApiError(413, 'PDF exceeds 20 MB')
    const form = await req.formData(),
      file = form.get('file'),
      accountId = form.get('accountId')
    if (!(file instanceof File) || typeof accountId !== 'string')
      throw new ApiError(400, 'Missing PDF or account')
    await ownedAccount(db, accountId, uid)
    if (file.size > 20 * 1024 * 1024)
      throw new ApiError(413, 'PDF exceeds 20 MB')
    const buffer = Buffer.from(await file.arrayBuffer())
    if (
      file.type !== 'application/pdf' ||
      buffer.subarray(0, 5).toString() !== '%PDF-'
    )
      throw new ApiError(400, 'Upload a valid PDF')
    const statement = await db.statement.create({
      data: { accountId, fileName: file.name.slice(0, 255) },
    })
    try {
      const parsed = await parsePDFBuffer(buffer)
      if (!parsed.transactions.length)
        throw new ApiError(422, parsed.errors[0] || 'No transactions found')
      return await atomic(async (tx) => {
        await lockAccounts(tx, [accountId])
        await ownedAccount(tx, accountId, uid)
        const categories = await tx.category.findMany({
            where: { userId: uid },
          }),
          map = new Map(categories.map((c) => [c.name, c.id]))
        const seen = new Map<string, number>()
        let imported = 0,
          skipped = 0,
          delta = decimal(0)
        for (const row of parsed.transactions) {
          const amount = decimal(row.amount.toFixed(2))
          if (!amount.isFinite() || amount.isZero()) continue
          const identity = `${row.date.toISOString().slice(0, 10)}|${amount.toFixed(2)}|${row.description.trim()}`
          const occurrence = (seen.get(identity) || 0) + 1
          seen.set(identity, occurrence)
          const importKey =
            'pdf:' +
            createHash('sha256')
              .update(identity + '|' + occurrence)
              .digest('hex')
          if (
            await tx.transaction.findUnique({
              where: { accountId_importKey: { accountId, importKey } },
            })
          ) {
            skipped++
            continue
          }
          await tx.transaction.create({
            data: {
              accountId,
              date: row.date,
              description: row.description,
              amount,
              type: row.type,
              categoryId: map.get(row.category) || null,
              importedFrom: file.name.slice(0, 255),
              importKey,
            },
          })
          imported++
          delta = delta.add(amount)
        }
        await tx.bankAccount.update({
          where: { id: accountId },
          data: { balance: { increment: delta } },
        })
        await tx.statement.update({
          where: { id: statement.id },
          data: { status: 'COMPLETED', parsedCount: imported },
        })
        return {
          success: true,
          imported,
          skipped,
          total: parsed.transactions.length,
          errors: parsed.errors,
        }
      })
    } catch (e) {
      await db.statement.update({
        where: { id: statement.id },
        data: {
          status: 'FAILED',
          errorMsg: e instanceof ApiError ? e.message : 'Import failed',
        },
      })
      throw e
    }
  })
}
