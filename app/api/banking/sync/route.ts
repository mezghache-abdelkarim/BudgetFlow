import { NextRequest } from 'next/server'
import { api, userId } from '@/lib/api'
import { db } from '@/lib/db'
import { ApiError } from '@/lib/finance'
import { isBankSyncEnabled, syncBankAccount } from '@/lib/truelayer'
import { z } from 'zod'
export async function POST(req: NextRequest) {
  return api(async () => {
    if (!isBankSyncEnabled())
      throw new ApiError(404, 'Bank sync is not configured')
    const uid = await userId(),
      { accountId } = z
        .object({ accountId: z.string().optional() })
        .parse(await req.json())
    const connections = await db.bankConnection.findMany({
      where: {
        userId: uid,
        ...(accountId ? { bankAccountId: accountId } : {}),
      },
    })
    if (accountId && !connections.length)
      throw new ApiError(404, 'Bank connection not found')
    const results = []
    for (const connection of connections) {
      const result = await syncBankAccount(connection.bankAccountId)
      if (accountId) {
        if (!result.success) throw new ApiError(result.status, result.error)
        return result
      }
      results.push({ accountId: connection.bankAccountId, ...result })
    }
    return { results }
  })
}
