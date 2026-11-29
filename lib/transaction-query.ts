import { Prisma } from '@prisma/client'
import { monthRange } from './finance'
import { z } from 'zod'
export function transactionWhere(
  userId: string,
  p: URLSearchParams,
): Prisma.TransactionWhereInput {
  const type = p.get('type')
  if (type) z.enum(['INCOME', 'EXPENSE', 'TRANSFER']).parse(type)
  return {
    account: { userId },
    ...(p.get('accountId') ? { accountId: p.get('accountId')! } : {}),
    ...(p.get('month') ? { date: monthRange(p.get('month')!) } : {}),
    ...(type ? { type: type as 'INCOME' | 'EXPENSE' | 'TRANSFER' } : {}),
    ...(p.get('search')
      ? {
          description: {
            contains: p.get('search')!.slice(0, 300),
            mode: 'insensitive' as const,
          },
        }
      : {}),
  }
}
