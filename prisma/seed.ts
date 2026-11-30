import { PrismaClient, Prisma } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { guardDatabase } from '../scripts/guard-db.mjs'
import { DEFAULT_CATEGORIES } from '../lib/categorizer'
import { createTransaction, TxInput } from '../lib/finance'
const db = new PrismaClient()
const test = process.argv.includes('--test')
guardDatabase(test ? 'test' : 'development')
const ref = new Date(
  (test
    ? '2026-11-20'
    : process.env.SEED_REFERENCE_DATE ||
      new Date().toISOString().slice(0, 10)) + 'T00:00:00Z',
)
if (isNaN(ref.getTime())) throw new Error('Invalid SEED_REFERENCE_DATE')
const password = test ? 'TestPass123!' : 'BudgetFlowDemo123!'
async function main() {
  if (test) await db.authAttempt.deleteMany()
  const hashed = await bcrypt.hash(
    password,
    test ? '$2b$12$abcdefghijklmnopqrstuu' : 12,
  )
  for (let u = 1; u <= 3; u++) {
    const prefix = `${test ? 'test' : 'demo'}-${u}`,
      email = `${test ? 'test' : 'demo'}${u}@budgetflow.example`
    await db.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(724619)`
        // Completed seed manifests are stable: never reset a user's later edits.
        if (await tx.user.findUnique({ where: { id: prefix } })) return
        await tx.user.create({
          data: {
            id: prefix,
            email,
            createdAt: ref,
            updatedAt: ref,
            name: ['Alex Morgan', 'Jamie Chen', 'Taylor Brooks'][u - 1],
            password: hashed,
            preference: {
              create: {
                id: `${prefix}-preference`,
                baseCurrency: 'CAD',
                createdAt: ref,
                updatedAt: ref,
              },
            },
          },
        })
        let sequence = 0
        const seedTransaction = (data: TxInput) =>
          createTransaction(tx, prefix, data, {
            id: `${prefix}-tx-${String(++sequence).padStart(3, '0')}`,
            createdAt: ref,
            updatedAt: ref,
          })
        const categories = [
          ...DEFAULT_CATEGORIES,
          { name: 'Gifts', color: '#7c3aed', icon: '🎁', keywords: [] },
        ]
        for (let i = 0; i < categories.length; i++) {
          const c = categories[i]
          await tx.category.create({
            data: {
              id: `${prefix}-cat-${i}`,
              createdAt: ref,
              userId: prefix,
              name: c.name,
              color: c.color,
              icon: c.icon,
              isDefault: true,
            },
          })
        }
        const cat = (name: string) =>
          `${prefix}-cat-${categories.findIndex((c) => c.name === name)}`
        const checking = `${prefix}-checking`,
          savings = `${prefix}-savings`,
          card = `${prefix}-card`
        for (const [id, name, type, opening, color] of [
          [checking, 'Everyday checking', 'CHECKING', 2500, '#0f766e'],
          [savings, 'Future fund', 'SAVINGS', 5000, '#2563eb'],
          [card, 'Everyday rewards', 'CREDIT_CARD', -400, '#7c3aed'],
        ] as const)
          await tx.bankAccount.create({
            data: {
              id,
              name,
              createdAt: ref,
              updatedAt: ref,
              bankName: 'Maple Demo Bank',
              type,
              userId: prefix,
              currency: u === 3 && type === 'CREDIT_CARD' ? 'USD' : 'CAD',
              openingBalance: opening,
              balance: opening,
              color,
            },
          })
        for (let m = 0; m < 12; m++) {
          const date = new Date(
              Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() - 11 + m, 1),
            ),
            month = date.toISOString().slice(0, 7)
          const at = (day: number) => `${month}-${String(day).padStart(2, '0')}`
          const add = async (
            accountId: string,
            day: number,
            description: string,
            amount: string,
            type: 'INCOME' | 'EXPENSE',
            category: string,
          ) =>
            seedTransaction({
              accountId,
              date: at(day),
              description,
              amount,
              type,
              categoryId: cat(category),
            })
          await add(
            checking,
            1,
            'Salary · Northstar Studio',
            '4200.00',
            'INCOME',
            'Income',
          )
          await add(
            checking,
            2,
            'Monthly rent',
            '1450.00',
            'EXPENSE',
            'Housing & Rent',
          )
          await add(
            checking,
            5,
            'Maple Market groceries',
            String(185 + u * 5 + m) + '.35',
            'EXPENSE',
            'Groceries',
          )
          await add(
            checking,
            9,
            'Transit pass',
            '105.00',
            'EXPENSE',
            'Transport',
          )
          await add(
            card,
            12,
            'Streambox subscription',
            '18.99',
            'EXPENSE',
            'Subscriptions',
          )
          await add(
            card,
            15,
            'Neighbourhood cafe',
            '32.45',
            'EXPENSE',
            'Food & Dining',
          )
          await add(
            checking,
            18,
            'Internet service',
            '69.95',
            'EXPENSE',
            'Utilities',
          )
          await seedTransaction({
            accountId: checking,
            transferToId: savings,
            date: at(3),
            description: 'Monthly savings',
            amount: '300.00',
            type: 'TRANSFER',
          })
          await seedTransaction({
            accountId: checking,
            transferToId: card,
            date: at(16),
            description: 'Credit card payment',
            amount: '100.00',
            receivedAmount: u === 3 ? '72.50' : undefined,
            type: 'TRANSFER',
          })
          await tx.budget.create({
            data: {
              id: `${prefix}-budget-${month}`,
              createdAt: ref,
              updatedAt: ref,
              userId: prefix,
              categoryId: cat('Groceries'),
              month,
              currency: 'CAD',
              amount: '350.00',
            },
          })
        }
        for (let r = 0; r < (u === 1 ? 4 : 3); r++)
          await tx.recurringTransaction.create({
            data: {
              id: `${prefix}-rec-${r}`,
              createdAt: ref,
              userId: prefix,
              accountId: checking,
              categoryId: cat(r === 0 ? 'Housing & Rent' : 'Subscriptions'),
              description: r === 0 ? 'Monthly rent' : `Subscription ${r}`,
              amount: r === 0 ? '1450.00' : '25.00',
              type: 'EXPENSE',
              frequency: 'monthly',
              nextDate: new Date(
                Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() + 1, r + 1),
              ),
            },
          })
        for (let g = 0; g < 3; g++) {
          const goalId = `${prefix}-goal-${g}`,
            completed = g === 0
          await tx.savingsGoal.create({
            data: {
              id: goalId,
              createdAt: ref,
              updatedAt: ref,
              userId: prefix,
              accountId: savings,
              name: ['Emergency fund', 'Summer in the mountains', 'New laptop'][
                g
              ],
              target: completed ? '500.00' : g === 1 ? '2500.00' : '1800.00',
              deadline:
                g === 2
                  ? null
                  : new Date(Date.UTC(ref.getUTCFullYear() + 1, g + 3, 1)),
            },
          })
          for (let c = 0; c < 5; c++)
            await tx.savingsContribution.create({
              data: {
                id: `${goalId}-c-${c}`,
                createdAt: ref,
                goalId,
                amount: completed ? '100.00' : '75.00',
                date: new Date(
                  Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() - 4 + c, 4),
                ),
                requestId: `seed-${c}`,
              },
            })
        }
        await tx.bankAccount.updateMany({
          where: { userId: prefix },
          data: { updatedAt: ref },
        })
      },
      { timeout: 60000 },
    )
  }
  const users = await db.user.findMany({
    where: { id: { startsWith: test ? 'test-' : 'demo-' } },
  })
  const accounts = await db.bankAccount.findMany({
    where: { userId: { in: users.map((u) => u.id) } },
  })
  for (const a of accounts) {
    const sum = await db.transaction.aggregate({
      where: { accountId: a.id },
      _sum: { amount: true },
    })
    if (!a.openingBalance.add(sum._sum.amount || 0).eq(a.balance))
      throw new Error(`Balance invariant failed: ${a.id}`)
  }
  const ids = users.map((u) => u.id)
  console.log(
    JSON.stringify({
      dataset: test ? 'test' : 'demo',
      users: users.length,
      accounts: accounts.length,
      categories: await db.category.count({ where: { userId: { in: ids } } }),
      transactions: await db.transaction.count({
        where: { account: { userId: { in: ids } } },
      }),
      budgets: await db.budget.count({ where: { userId: { in: ids } } }),
      recurring: await db.recurringTransaction.count({
        where: { userId: { in: ids } },
      }),
      goals: await db.savingsGoal.count({ where: { userId: { in: ids } } }),
      contributions: await db.savingsContribution.count({
        where: { goal: { userId: { in: ids } } },
      }),
      balanceInvariants: 'passed',
    }),
  )
}
main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
