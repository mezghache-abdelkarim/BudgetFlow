import { z } from 'zod'
import { moneyInput, currencyInput } from './finance'
export const accountSchema = z.object({
  name: z.string().trim().min(1).max(100),
  bankName: z.string().trim().min(1).max(100),
  currency: currencyInput.default('CAD'),
  balance: moneyInput.default('0'),
  type: z.enum(['CHECKING', 'SAVINGS', 'CREDIT_CARD']).default('CHECKING'),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#0F766E'),
})
