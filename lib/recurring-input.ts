import { z } from 'zod'
import { positiveMoney, dateInput } from './finance'
export const recurringInput = z.object({
  accountId: z.string(),
  categoryId: z.string().nullable().optional(),
  description: z.string().trim().min(1).max(200),
  amount: positiveMoney,
  type: z.enum(['INCOME', 'EXPENSE']).default('EXPENSE'),
  frequency: z
    .enum(['daily', 'weekly', 'monthly', 'yearly'])
    .default('monthly'),
  nextDate: dateInput,
  active: z.boolean().default(true),
})
